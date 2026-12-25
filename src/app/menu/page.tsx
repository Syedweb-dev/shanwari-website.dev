"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Download,
  Flame,
  Plus,
  Printer,
  Search,
  UtensilsCrossed,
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
import CartToast from "@/components/CartToast";
import FillingHeartButton from "@/components/FillingHeartButton";
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import {
  useShinwariTheme,
  FloatingThemeSwitcher,
} from "@/components/ThemeToggle";

export default function FullMenuPage() {
  const { theme, toggleTheme } = useShinwariTheme();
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
    onStoreClosedLive: (reason) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastMsg(`Kitchen Closed: ${reason}`);
      toastTimerRef.current = setTimeout(() => setToastMsg(null), 5000);
    },
    onStoreOpenedLive: () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastMsg("Kitchen is now OPEN — Accepting live orders!");
      toastTimerRef.current = setTimeout(() => setToastMsg(null), 4000);
    },
  });
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);
  const cartBtnRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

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
    if (!/pepsi|coke|coca|sprite|7up|fanta|dew|sting|water|cold drink|beverage|bottle|mirinda|marinda/i.test(product.name)) {
      triggerKitchenDispatch(product);
    }
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMsg(`${quantity}× ${product.name} added to order`);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3200);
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

  const filteredMenu = useMemo(
    () =>
      products.filter((p) => {
        if (p.is_available === false) return false;
        // Strictly hide cold drinks / bottles from the menu grid (add-on only)
        if (isBottleOrDrink(p)) return false;
        if (activeCategory === "all" && p.is_deal) return false;
        const matchesCategory =
          activeCategory === "all" || p.category_id === activeCategory;
        const matchesSearch =
          !searchQuery.trim() ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.description?.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCategory && matchesSearch;
      }),
    [products, activeCategory, searchQuery, isBottleOrDrink]
  );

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

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark ? "bg-[#141210] text-[#faf7f2]" : "bg-[#F7F5F0] text-zinc-900"
      }`}
    >
      <SeoStructuredData settings={settings} sla={sla} products={products} categories={categories} pageType="menu" />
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

      <main className="pt-28 pb-24 px-4 sm:px-6 mx-auto max-w-7xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-goldSoft hover:underline mb-3"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Home
            </Link>
            <h1
              className={`font-display text-4xl sm:text-5xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              Complete Kitchen Menu
            </h1>
            <p
              className={`mt-2 text-sm ${
                isDark ? "text-slate-300" : "text-zinc-600"
              }`}
            >
              {settings.hotel_name} • {settings.location_label}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                placeholder="Search dishes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none shadow-sm ${
                  isDark
                    ? "bg-white/[0.1] text-white placeholder-slate-400"
                    : "bg-white text-zinc-900 placeholder-zinc-400"
                }`}
              />
            </div>

            {menuDownloadUrl && (
              <a
                href={menuDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Menu Card</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold shadow-sm transition-colors ${
                isDark
                  ? "bg-white/[0.1] hover:bg-white/[0.18] text-white"
                  : "bg-white hover:bg-zinc-950 hover:text-white text-zinc-900"
              }`}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Save / Print PDF</span>
            </button>
          </div>
        </div>

        {/* Sliding Category Tabs */}
        {visibleCategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8">
            {[
              { id: "all", name: "All Dishes" },
              ...visibleCategories.map((c) => ({ id: c.id, name: c.name })),
            ].map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`relative shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                    active
                      ? "text-zinc-950"
                      : isDark
                      ? "text-zinc-200 hover:text-white"
                      : "text-zinc-700 hover:text-zinc-950"
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="menu-category-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-amber-400 shadow-md"
                    />
                  ) : (
                    <span
                      className={`absolute inset-0 rounded-full border ${
                        isDark
                          ? "bg-white/[0.06] border-white/10"
                          : "bg-white border-zinc-200"
                      }`}
                    />
                  )}
                  <span className="relative z-10">{tab.name}</span>
                </button>
              );
            })}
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
              No Dishes Found
            </h3>
            <p
              className={`mt-2 text-sm max-w-md mx-auto ${
                isDark ? "text-slate-300" : "text-zinc-600"
              }`}
            >
              Try clearing your search filter or selecting another category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMenu.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                whileHover={{ y: -4 }}
                onClick={() => (item.is_deal ? setSelectedDeal(item) : setSelectedProduct(item))}
                className="glass-adaptive rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-2xl transition-shadow"
              >
                <div className="relative aspect-square bg-zinc-900 shinwari-shimmer overflow-hidden">
                  <div className="absolute top-3 right-3 z-10">
                    <FillingHeartButton itemId={item.id} />
                  </div>
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = "/images/shinwari-logo.png";
                      }}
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
                      className={`font-display text-xl font-bold ${
                        isDark ? "text-white" : "text-zinc-950"
                      }`}
                    >
                      {item.name}
                    </h3>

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
            ))}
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
      <CartToast
        message={toastMsg}
        onViewOrder={() => {
          setToastMsg(null);
          setCartOpen(true);
        }}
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
