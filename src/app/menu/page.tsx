"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Download,
  Flame,
  Printer,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useRealtimeStoreConfig } from "@/lib/useRealtimeStoreConfig";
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
import ProductModal from "@/components/ProductModal";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import Footer from "@/components/Footer";
import SeoStructuredData from "@/components/SeoStructuredData";
import DealDetailsModal from "@/components/DealDetailsModal";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import FillingHeartButton from "@/components/FillingHeartButton";
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import { useShinwariTheme } from "@/components/ThemeToggle";

type MainFilter = "all" | "menu" | "deals" | "specials";

export default function FullMenuPage() {
  const { theme } = useShinwariTheme();
  const isDark = theme === "dark";

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  useRealtimeStoreConfig({
    setSettings,
    setSla,
    setCategories,
    setProducts,
  });

  const [mainFilter, setMainFilter] = useState<MainFilter>("all");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);
  const cartBtnRef = useRef<HTMLButtonElement>(null);

  const updateCart = useCallback((updater: (prev: CartItem[]) => CartItem[]) => {
    setCart((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem("shinwari_cart", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const readCart = () => {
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
    readCart();
    window.addEventListener("storage", readCart);
    return () => window.removeEventListener("storage", readCart);
  }, []);

  useEffect(() => {
    try {
      const cached = localStorage.getItem("shinwari_catalog_cache_v1");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.settings) setSettings(parsed.settings);
        if (parsed.sla) setSla(parsed.sla);
        if (Array.isArray(parsed.categories)) setCategories(parsed.categories);
        if (Array.isArray(parsed.products)) setProducts(parsed.products);
      }
    } catch {
      // ignore
    }

    if (!isSupabaseConfigured) return;

    const loadData = async () => {
      try {
        const timeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), 4000)
        );
        const fetchAll = Promise.all([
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

        const [settingsRes, slaRes, catRes, prodRes] = await Promise.race([
          fetchAll,
          timeout,
        ]);

        if (settingsRes.data) setSettings(settingsRes.data as SiteSettings);
        if (slaRes.data) setSla(slaRes.data as SlaSettings);
        if (catRes.data) setCategories(catRes.data as Category[]);
        if (prodRes.data) setProducts(prodRes.data as Product[]);
      } catch {
        // graceful fallback
      }
    };

    loadData();
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("print=1")) {
      const t = setTimeout(() => window.print(), 650);
      return () => clearTimeout(t);
    }
  }, [products]);

  const triggerKitchenDispatch = (product: Product) => {
    const id = Date.now();
    setKitchenDispatch({ id, image: product.image_url, name: product.name });
    setTimeout(() => {
      setKitchenDispatch((curr) => (curr?.id === id ? null : curr));
    }, 2150);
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

    updateCart((prev) => {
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
    if (
      !/pepsi|coke|coca|sprite|7up|fanta|dew|sting|water|cold drink|beverage|bottle|mirinda|marinda/i.test(
        product.name
      )
    ) {
      triggerKitchenDispatch(product);
    }
  };

  const handleUpdateQuantity = (cartId: string, delta: number) => {
    updateCart((prev) =>
      prev
        .map((item) =>
          item.cartId === cartId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const COLD_DRINK_RE =
    /pepsi|coke|coca|sprite|7up|fanta|dew|sting|water|cold drink|beverage|bottle|mirinda|marinda|cola/i;

  const coldDrinkCatIds = useMemo(
    () =>
      new Set(
        categories
          .filter((c) => {
            const s = (c.slug || "").toLowerCase();
            const n = (c.name || "").toLowerCase();
            return (
              s.includes("cold") ||
              s.includes("drink") ||
              s.includes("beverage") ||
              s.includes("bottle") ||
              n.includes("cold") ||
              n.includes("drink") ||
              n.includes("beverage") ||
              n.includes("bottle")
            );
          })
          .map((c) => c.id)
      ),
    [categories]
  );

  const visibleCategories = useMemo(
    () =>
      categories.filter((c) => {
        if (coldDrinkCatIds.has(c.id)) return false;
        const s = (c.slug || "").toLowerCase();
        const n = (c.name || "").toLowerCase();
        return !(s.includes("deal") || n.includes("deal"));
      }),
    [categories, coldDrinkCatIds]
  );

  const isBottleOrDrink = useCallback(
    (p: Product) =>
      Boolean(p.category_id && coldDrinkCatIds.has(p.category_id)) ||
      COLD_DRINK_RE.test(p.name || ""),
    [coldDrinkCatIds]
  );

  const allPublicItems = useMemo(
    () => products.filter((p) => p.is_available !== false && !isBottleOrDrink(p)),
    [products, isBottleOrDrink]
  );

  const counts = useMemo(() => {
    const deals = allPublicItems.filter((p) => p.is_deal).length;
    const specials = allPublicItems.filter((p) => p.is_special && !p.is_deal).length;
    const menu = allPublicItems.filter((p) => !p.is_deal).length;
    return { all: allPublicItems.length, menu, deals, specials };
  }, [allPublicItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPublicItems.filter((p) => {
      if (mainFilter === "deals" && !p.is_deal) return false;
      if (mainFilter === "specials" && (!p.is_special || p.is_deal)) return false;
      if (mainFilter === "menu" && p.is_deal) return false;
      if (
        mainFilter === "menu" &&
        activeCategory !== "all" &&
        p.category_id !== activeCategory
      ) {
        return false;
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description || "").toLowerCase().includes(q) ||
          (p.deal_badge || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allPublicItems, mainFilter, activeCategory, searchQuery]);

  const coldDrinks = useMemo(
    () =>
      products.filter(
        (p) => p.is_available !== false && !p.is_deal && isBottleOrDrink(p)
      ),
    [products, isBottleOrDrink]
  );

  const totalCartItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartRect = cartBtnRef.current?.getBoundingClientRect();
  const menuDownloadUrl = settings.sections.menu_download_url?.trim();

  const mainTabs: Array<{ id: MainFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "menu", label: "Menu", count: counts.menu },
    { id: "deals", label: "Deals", count: counts.deals },
    { id: "specials", label: "Signature Cuts", count: counts.specials },
  ];

  const openDetails = (item: Product) => {
    if (item.is_deal) setSelectedDeal(item);
    else setSelectedProduct(item);
  };

  return (
    <div
      className={`min-h-screen transition-colors duration-300 relative overflow-x-hidden ${
        isDark ? "bg-[#0a0a0b] text-[#faf7f2]" : "bg-[#F7F5F0] text-zinc-900"
      }`}
    >
      {/* Subtle Ambient Page Backdrop */}
      {isDark && (
        <>
          <img
            src="/images/bg-marquee-menu.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-[0.18]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#0a0a0b]/80 via-[#0a0a0b]/85 to-[#0a0a0b]"
          />
        </>
      )}

      <SeoStructuredData
        settings={settings}
        sla={sla}
        products={products}
        categories={categories}
        pageType="menu"
      />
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

      <main className="relative z-10 pt-28 pb-28 px-4 sm:px-6 mx-auto max-w-7xl">
        {/* Centered Editorial Heading + Prominent Elevated Search Bar */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-10">
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${
              isDark ? "text-zinc-300" : "text-zinc-600"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>

          <h1
            className={`font-display text-4xl sm:text-6xl font-black tracking-tight ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            Menu, Deals &amp; Signature Cuts
          </h1>
          <p
            className={`text-sm sm:text-base ${
              isDark ? "text-zinc-300" : "text-zinc-600"
            }`}
          >
            {settings.hotel_name} · {settings.location_label}
          </p>

          {/* Prominent Elevated Search Bar */}
          <div className="pt-3 max-w-2xl mx-auto">
            <div className="relative">
              <Search className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-950" />
              <input
                type="text"
                placeholder="Search karahi, deals, platters, signature cuts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full bg-white text-zinc-950 placeholder:text-zinc-500 pl-13 pr-12 py-4 text-sm sm:text-base font-semibold shadow-[0_18px_50px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.65)] focus:outline-none focus:ring-4 focus:ring-white/30 transition"
                style={{ paddingLeft: "3.25rem" }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-zinc-900 text-white flex items-center justify-center hover:bg-zinc-700 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Main Unified Filter Pills: All | Menu | Deals | Signature Cuts */}
          <div className="pt-4 flex flex-wrap items-center justify-center gap-2.5">
            {mainTabs.map((tab) => {
              const active = mainFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMainFilter(tab.id);
                    if (tab.id !== "menu") setActiveCategory("all");
                  }}
                  className={`relative rounded-full px-5 py-2.5 text-xs sm:text-sm font-extrabold transition-all ${
                    active
                      ? "bg-white text-zinc-950 shadow-[0_10px_28px_rgba(255,255,255,0.18)] scale-[1.03]"
                      : isDark
                      ? "bg-white/[0.08] border border-white/15 text-zinc-200 hover:bg-white/[0.15] hover:text-white"
                      : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`ml-2 font-mono text-[10px] ${
                      active ? "text-zinc-600" : "opacity-65"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Secondary Category Filter (only when browsing Menu tab) */}
          {mainFilter === "menu" && visibleCategories.length > 0 && (
            <div className="pt-2 flex items-center justify-center gap-2 overflow-x-auto pb-1">
              {[
                { id: "all", name: "All Categories" },
                ...visibleCategories.map((c) => ({ id: c.id, name: c.name })),
              ].map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? "bg-zinc-200 text-zinc-950"
                        : isDark
                        ? "bg-white/[0.05] text-zinc-300 hover:text-white"
                        : "bg-zinc-200/70 text-zinc-700"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Print / Download Actions */}
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            {menuDownloadUrl && (
              <a
                href={menuDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] hover:bg-white hover:text-zinc-950 px-4 py-2 text-[11px] font-bold transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Menu Card</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] hover:bg-white hover:text-zinc-950 px-4 py-2 text-[11px] font-bold transition"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Save / Print PDF</span>
            </button>
          </div>
        </div>

        {/* Borderless Editorial Dish Showcase (ZERO Boxy Grid Borders!) */}
        {filteredItems.length === 0 ? (
          <div className="py-20 text-center">
            <UtensilsCrossed className="h-10 w-10 text-zinc-400 mx-auto mb-4 opacity-70" />
            <h3
              className={`font-display text-2xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              No Items Found
            </h3>
            <p
              className={`mt-2 text-sm max-w-md mx-auto ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              Try clearing your search or switching back to All.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setMainFilter("all");
                setActiveCategory("all");
              }}
              className="mt-5 rounded-full bg-white text-zinc-950 px-6 py-2.5 text-xs font-extrabold hover:bg-zinc-200 transition"
            >
              Show Everything
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-16 pt-6">
            {filteredItems.map((item) => {
              const isDeal = Boolean(item.is_deal);
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  whileHover={{ y: -8 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => openDetails(item)}
                  className="group relative flex flex-col items-center text-center cursor-pointer"
                >
                  {/* Borderless Circular / Rounded Dish Image */}
                  <div
                    className={`relative h-60 w-60 sm:h-64 sm:w-64 overflow-hidden bg-zinc-950/90 transition-all duration-500 ${
                      isDeal ? "rounded-[30px]" : "rounded-full"
                    } ring-1 ring-white/20 shadow-[0_26px_60px_rgba(0,0,0,0.82)] group-hover:ring-2 group-hover:ring-white/90 group-hover:shadow-[0_34px_75px_rgba(0,0,0,0.92),0_0_45px_rgba(255,255,255,0.14)]`}
                  >
                    <div className="absolute top-3.5 right-3.5 z-10">
                      <FillingHeartButton itemId={item.id} />
                    </div>
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            "/images/shinwari-logo.png";
                        }}
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center">
                        <Flame className="h-12 w-12 text-white/30" />
                      </div>
                    )}
                    {(item.deal_badge || isDeal || item.is_special) && (
                      <span className="absolute bottom-3.5 left-1/2 -translate-x-1/2 rounded-full bg-white text-zinc-950 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow whitespace-nowrap">
                        {item.deal_badge || (isDeal ? "Deal" : "Signature")}
                      </span>
                    )}
                  </div>

                  {/* Clean Floating Title, Price & Actions */}
                  <div className="mt-5 max-w-[300px] space-y-1.5">
                    <h3
                      className={`font-display text-2xl font-black tracking-tight ${
                        isDark ? "text-white" : "text-zinc-950"
                      }`}
                    >
                      {item.name}
                    </h3>
                    <div
                      className={`font-mono text-base font-bold ${
                        isDark ? "text-zinc-200" : "text-zinc-800"
                      }`}
                    >
                      {formatRs(item.base_price)}
                    </div>
                    {item.prep_minutes > 0 && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        <Clock className="h-3 w-3" />
                        <span>~{item.prep_minutes} min</span>
                      </div>
                    )}
                    {item.description && (
                      <p
                        className={`text-xs leading-relaxed line-clamp-2 pt-0.5 ${
                          isDark ? "text-zinc-400" : "text-zinc-600"
                        }`}
                      >
                        {item.description}
                      </p>
                    )}

                    <div className="pt-3 flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetails(item);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 px-5 py-2.5 text-xs font-extrabold shadow-lg transition hover:scale-105 active:scale-95"
                      >
                        <span>Order Now</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetails(item);
                        }}
                        className={`inline-flex items-center rounded-full px-4 py-2.5 text-xs font-bold border transition ${
                          isDark
                            ? "border-white/25 text-zinc-100 hover:bg-white/10"
                            : "border-zinc-300 text-zinc-800 hover:bg-zinc-100"
                        }`}
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      <Footer settings={settings} theme={theme} />

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        theme={theme}
        coldDrinks={coldDrinks}
        onAddColdDrink={(drink, varLabel, unitPrice) =>
          handleAddToCart(drink, varLabel, unitPrice, [], 1)
        }
      />
      <DealDetailsModal
        deal={selectedDeal}
        onClose={() => setSelectedDeal(null)}
        onOrderDeal={(dealItem, qty) => {
          handleAddToCart(dealItem, "Combo Deal", dealItem.base_price, [], qty);
        }}
        theme={theme}
        coldDrinks={coldDrinks}
        onAddColdDrink={(drink, varLabel, unitPrice) =>
          handleAddToCart(drink, varLabel, unitPrice, [], 1)
        }
      />
      <CookieConsentBanner />

      <CartCheckoutDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onRemoveItem={(id) =>
          updateCart((prev) => prev.filter((item) => item.cartId !== id))
        }
        onUpdateQuantity={handleUpdateQuantity}
        onClearCart={() => updateCart(() => [])}
        settings={settings}
        sla={sla}
        coldDrinks={coldDrinks}
        onAddColdDrink={(drink, varLabel, unitPrice) =>
          handleAddToCart(drink, varLabel, unitPrice, [], 1)
        }
      />
    </div>
  );
}
