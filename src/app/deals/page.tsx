"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Plus, Search } from "lucide-react";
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
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import {
  useShinwariTheme,
  FloatingThemeSwitcher,
} from "@/components/ThemeToggle";

export default function AllDealsPage() {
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

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);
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
    if (!isSupabaseConfigured) return;
    let active = true;
    (async () => {
      try {
        const [setRes, slaRes, catRes, prodRes] = await Promise.all([
          supabase.from("site_settings").select("*").limit(1).maybeSingle(),
          supabase.from("sla_settings").select("*").limit(1).maybeSingle(),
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
        if (!active) return;
        if (setRes.data) setSettings(setRes.data as SiteSettings);
        if (slaRes.data) setSla(slaRes.data as SlaSettings);
        if (catRes.data) setCategories(catRes.data as Category[]);
        if (prodRes.data) setProducts(prodRes.data as Product[]);
      } catch {
        // keep defaults
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const coldDrinks = useMemo(() => {
    const drinkCat = categories.find((c) =>
      `${c.name} ${c.slug}`.toLowerCase().match(/drink|beverage|soda|cold/)
    );
    return products.filter(
      (p) =>
        p.is_available &&
        ((drinkCat && p.category_id === drinkCat.id) ||
          p.name.toLowerCase().match(/pepsi|coke|sprite|7up|fanta|dew|cola|water/))
    );
  }, [categories, products]);

  const allDeals = useMemo(() => {
    const base = products.filter((p) => p.is_deal);
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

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

  const cartCount = useMemo(
    () => cart.reduce((sum, i) => sum + i.quantity, 0),
    [cart]
  );

  return (
    <div className="min-h-screen shinwari-band-deals">
      <SeoStructuredData
        settings={settings}
        sla={sla}
        products={products}
        categories={categories}
      />
      <Navbar
        settings={settings}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />
      <FloatingThemeSwitcher theme={theme} onToggle={toggleTheme} />
      <KitchenDispatchAnimation
        activeDispatch={kitchenDispatch}
        targetRect={null}
        hotelName={settings.hotel_name}
      />

      <main className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-32 pb-24">
        <div className="flex flex-col items-center text-center gap-4 mb-12">
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition ${
              isDark
                ? "text-amber-200/80 hover:text-amber-200"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
          <h1
            className={`font-display text-4xl sm:text-5xl font-bold tracking-tight ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            Our Deals
          </h1>
          <p
            className={`max-w-xl text-sm sm:text-base ${
              isDark ? "text-amber-100/80" : "text-zinc-700"
            }`}
          >
            Every active combo platter, karahi package, and live kitchen special — updated in real time.
          </p>

          <div className="relative w-full max-w-sm mt-2">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Search deals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none ${
                isDark
                  ? "bg-white/[0.1] text-white placeholder-slate-400 border border-white/15"
                  : "bg-white text-zinc-900 placeholder-zinc-400 border border-zinc-200 shadow-sm"
              }`}
            />
          </div>
        </div>

        {allDeals.length === 0 ? (
          <div
            className={`rounded-3xl p-14 text-center text-sm ${
              isDark
                ? "bg-white/[0.04] text-slate-300 border border-white/10"
                : "bg-white text-zinc-600 border border-zinc-200"
            }`}
          >
            No matching deals are live right now. Explore the{" "}
            <Link href="/menu" className="text-gold underline font-semibold">
              Full Menu
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {allDeals.map((d) => (
              <motion.article
                key={d.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={`group rounded-3xl overflow-hidden flex flex-col border transition-transform duration-300 hover:-translate-y-1 ${
                  isDark
                    ? "bg-[#1a1614]/90 border-white/10 shadow-2xl"
                    : "bg-white border-zinc-200 shadow-md"
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                  {d.image_url ? (
                    <img
                      src={d.image_url}
                      alt={d.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h2
                      className={`font-display text-xl font-bold ${
                        isDark ? "text-white" : "text-zinc-950"
                      }`}
                    >
                      {d.name}
                    </h2>
                    {d.description && (
                      <p
                        className={`mt-1.5 text-xs sm:text-sm line-clamp-2 ${
                          isDark ? "text-slate-300" : "text-zinc-600"
                        }`}
                      >
                        {d.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider opacity-70">
                        Deal Price
                      </div>
                      <div className="text-lg font-extrabold text-goldSoft">
                        {formatRs(d.base_price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedDeal(d)}
                        className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                          isDark
                            ? "bg-white/10 hover:bg-white/20 text-white"
                            : "bg-zinc-100 hover:bg-zinc-200 text-zinc-900"
                        }`}
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddToCart(d, "Combo Deal", d.base_price, [], 1)
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-zinc-950 shadow-md"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Order</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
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

      <CartToast
        message={toastMsg}
        onViewOrder={() => {
          setToastMsg(null);
          setCartOpen(true);
        }}
      />
      <CookieConsentBanner />
    </div>
  );
}
