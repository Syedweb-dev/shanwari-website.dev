"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  LayoutGrid,
  Plus,
  Search,
  UtensilsCrossed,
  X,
  ArrowRight,
  Clock,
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
import HeroKenBurns from "@/components/HeroKenBurns";
import HeroFireBase from "@/components/HeroFireBase";
import HeroScrollVideo from "@/components/HeroScrollVideo";
import StatsStrip from "@/components/StatsStrip";
import MarqueeRow from "@/components/MarqueeRow";
import DeliveryGuaranteeShowcase from "@/components/DeliveryGuaranteeShowcase";
import ProductModal from "@/components/ProductModal";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import Footer from "@/components/Footer";
import SeoStructuredData from "@/components/SeoStructuredData";
import DealDetailsModal from "@/components/DealDetailsModal";
import TopVideosSection from "@/components/TopVideosSection";
import HotelSections from "@/components/HotelSections";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import CartToast from "@/components/CartToast";
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import LiveDealsButton from "@/components/LiveDealsButton";
import SectionStageNavigator from "@/components/SectionStageNavigator";
import DishStageShowcase from "@/components/DishStageShowcase";
import {
  useShinwariTheme,
  FloatingThemeSwitcher,
} from "@/components/ThemeToggle";

function SectionAmbientGlow(_props: { align?: "left" | "right" }) {
  return null;
}


const SHOWCASE_FALLBACK_PRODUCTS: Product[] = [
  {
    id: "sample-mutton-karahi",
    category_id: null,
    name: "Peshawari Mutton Karahi",
    description:
      "Fresh hand-cut mutton seared over blazing natural charcoal in a heavy iron wok with vine-ripened tomatoes, ginger, and crushed black pepper.",
    image_url: "/images/dish-mutton-karahi.jpg",
    base_price: 2600,
    variations: [
      { label: "Half KG", price: 2600 },
      { label: "Full KG", price: 4950 },
    ],
    addons: [],
    is_available: true,
    is_special: true,
    is_deal: false,
    deal_badge: "",
    prep_minutes: 25,
    sort_order: 1,
  },
  {
    id: "sample-dumba-karahi",
    category_id: null,
    name: "Namkeen Dumba Karahi",
    description:
      "Authentic Khyber-style tender lamb cooked in natural fat with Himalayan rock salt, roasted halved tomatoes, and whole green chilies.",
    image_url: "/images/dish-dumba-karahi.jpg",
    base_price: 3200,
    variations: [
      { label: "Half KG", price: 3200 },
      { label: "Full KG", price: 6100 },
    ],
    addons: [],
    is_available: true,
    is_special: true,
    is_deal: false,
    deal_badge: "",
    prep_minutes: 28,
    sort_order: 2,
  },
  {
    id: "sample-bbq-platter",
    category_id: null,
    name: "Charcoal BBQ & Seekh Platter",
    description:
      "Smoky malai chicken tikka, hand-minced beef seekh kebabs, fresh mint chutney, sliced red onions, and warm lemon wedges on hammered copper.",
    image_url: "/images/dish-bbq-platter.jpg",
    base_price: 1850,
    variations: [{ label: "Platter", price: 1850 }],
    addons: [],
    is_available: true,
    is_special: true,
    is_deal: true,
    deal_badge: "Live Deal",
    prep_minutes: 20,
    sort_order: 3,
  },
  {
    id: "sample-family-deal",
    category_id: null,
    name: "Royal Shinwari Family Deal",
    description:
      "Complete family feast featuring Full Mutton Karahi, 4 golden sesame Roghni Naan, smoky BBQ skewers, fresh raita, and salad on a brass tray.",
    image_url: "/images/dish-family-deal.jpg",
    base_price: 5400,
    variations: [{ label: "Family Combo", price: 5400 }],
    addons: [],
    is_available: true,
    is_special: false,
    is_deal: true,
    deal_badge: "Family Feast",
    prep_minutes: 30,
    sort_order: 4,
  },
];


function CountUpStat({
  target,
  suffix = "",
  durationMs = 1100,
}: {
  target: number;
  suffix?: string;
  durationMs?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [val, setVal] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let started = false;
    let rafId: number | null = null;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !started) {
          started = true;
          const t0 = performance.now();
          const tick = (now: number) => {
            const prog = Math.min(1, (now - t0) / durationMs);
            const eased = 1 - Math.pow(1 - prog, 3);
            setVal(Math.round(eased * target));
            if (prog < 1) rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [target, durationMs]);

  return (
    <span ref={ref}>
      {val}
      {suffix}
    </span>
  );
}

export default function HomePage() {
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
  const [viewAllMenu, setViewAllMenu] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [dealsDrawerOpen, setDealsDrawerOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const cartBtnRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      // ignore cache errors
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

        const nextSettings = (settingsRes.data as SiteSettings) || undefined;
        const nextSla = (slaRes.data as SlaSettings) || undefined;
        const nextCats = (catRes.data as Category[]) || undefined;
        const nextProds = (prodRes.data as Product[]) || undefined;

        if (nextSettings) setSettings(nextSettings);
        if (nextSla) setSla(nextSla);
        if (nextCats) setCategories(nextCats);
        if (nextProds) setProducts(nextProds);

        try {
          localStorage.setItem(
            "shinwari_catalog_cache_v1",
            JSON.stringify({
              settings: nextSettings || settings,
              sla: nextSla || sla,
              categories: nextCats || categories,
              products: nextProds || products,
            })
          );
        } catch {
          // ignore quota errors
        }
      } catch {
        // graceful fallback to cached/default data
      }
    };

    loadData();
  }, []);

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
    triggerKitchenDispatch(product);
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

  const specials = useMemo(
    () => products.filter((p) => p.is_special && !p.is_deal && p.is_available !== false),
    [products]
  );
  const coldDrinkCatIds = useMemo(
    () =>
      new Set(
        categories
          .filter(
            (c) =>
              c.slug.includes("cold") ||
              c.slug.includes("drink") ||
              c.slug.includes("beverage") ||
              c.name.toLowerCase().includes("cold drink")
          )
          .map((c) => c.id)
      ),
    [categories]
  );

  const isColdDrinkItem = useCallback(
    (p: Product) =>
      !p.is_deal &&
      ((p.category_id && coldDrinkCatIds.has(p.category_id)) ||
        /pepsi|coke|coca|sprite|7up|fanta|dew|sting|water/i.test(p.name)),
    [coldDrinkCatIds]
  );

  const coldDrinks = useMemo(
    () => products.filter((p) => p.is_available !== false && isColdDrinkItem(p)),
    [products, isColdDrinkItem]
  );

  const dishCategories = useMemo(
    () =>
      categories.filter(
        (c) =>
          !c.slug.includes("deal") &&
          !coldDrinkCatIds.has(c.id) &&
          products.some((p) => !p.is_deal && p.category_id === c.id && p.is_available !== false)
      ),
    [categories, coldDrinkCatIds, products]
  );

  const filteredMenu = useMemo(
    () =>
      products.filter((p) => {
        if (p.is_deal || p.is_available === false) return false;
        if (activeCategory === "all" && isColdDrinkItem(p)) return false;
        const matchesCategory =
          activeCategory === "all" || p.category_id === activeCategory;
        const matchesSearch =
          !searchQuery.trim() ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.description?.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCategory && matchesSearch;
      }),
    [products, activeCategory, searchQuery, isColdDrinkItem]
  );

  const totalCartItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartRect = cartBtnRef.current?.getBoundingClientRect();

  const renderProductCard = (item: Product, isMarquee = false) => {
    const openItem = () => {
      if (item.is_deal) setSelectedDeal(item);
      else setSelectedProduct(item);
    };

    return (
      <motion.div
        key={item.id}
        whileHover={{ y: -4 }}
        onClick={openItem}
        className={`glass-adaptive rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-2xl transition-shadow ${
          isMarquee ? "w-[285px] sm:w-[310px] shrink-0" : "w-full"
        }`}
      >
        <div className="relative aspect-square bg-zinc-900 overflow-hidden">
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

          </div>

          <div
            className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 ${
              isDark ? "border-white/15" : "border-zinc-200/80"
            }`}
          >
            <div>
              <span
                className={`text-[11px] block ${
                  isDark ? "text-slate-300" : "text-zinc-500"
                }`}
              >
                {item.is_deal ? "Deal Price" : "Starting from"}
              </span>
              <span
                className={`text-base font-bold ${
                  isDark ? "text-goldSoft" : "text-zinc-950"
                }`}
              >
                {formatRs(item.base_price)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openItem();
                }}
                className={`rounded-full px-3 py-2 text-[11px] font-bold transition ${
                  isDark
                    ? "bg-white/10 hover:bg-white/20 text-white"
                    : "bg-zinc-100 hover:bg-zinc-200 text-zinc-900"
                }`}
              >
                View Details
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openItem();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-gold hover:bg-amber-300 px-3.5 py-2 text-[11px] font-extrabold text-zinc-950 transition-all active:scale-95 shadow-md"
              >
                <Plus className="h-3 w-3" />
                Order
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <div
      className={`min-h-screen relative overflow-x-hidden transition-colors duration-300 ${
        isDark ? "bg-[#0F1218] text-white" : "bg-[#F5F7FB] text-zinc-900"
      }`}
    >
      {isDark && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div
            className="absolute top-[24%] -left-40 h-[460px] w-[460px] rounded-full"
            style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.05), transparent)" }}
          />
          <div
            className="absolute top-[58%] -right-40 h-[460px] w-[460px] rounded-full"
            style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.05), transparent)" }}
          />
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
      <SectionStageNavigator />
      <LiveDealsButton
        count={activeLiveDeals.length}
        onClick={() => setDealsDrawerOpen(true)}
      />

      <HeroScrollVideo
        hotelName={settings.hotel_name}
        promisedMinutes={sla.promised_minutes}
        videoSrc="/videos/hero-walkin.mp4"
        posterSrc="/images/dastarkhwan-table.jpg"
        onScrollToMenu={() => {
          document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
        }}
        onOpenDeals={() => setDealsDrawerOpen(true)}
      />

      {/* Continuous Fiery Charcoal Animation at Hero Base */}
      <HeroFireBase />

      {/* Dynamic Real-Time Animated Stats Strip */}
      <StatsStrip settings={settings} sla={sla} isDark={isDark} />

      {/* v82 Stage 1: Full Kitchen Menu (FIRST right below Hero & Stats) */}
      <DishStageShowcase
        id="menu"
        heading="Full Kitchen Menu"
        subtitle="Fresh mutton karahi, charcoal tikka, and hand-beaten naan — served straight from the iron wok."
        products={filteredMenu.length > 0 ? filteredMenu : products.length > 0 ? products : SHOWCASE_FALLBACK_PRODUCTS}
        paletteOffset={2}
        bgImageSrc="/images/dastarkhwan-table.jpg"
        dishShape="circle"
        actionHref="/menu"
        actionLabel="Browse Full Menu Grid"
        onViewDetails={(item) =>
          item.is_deal ? setSelectedDeal(item) : setSelectedProduct(item)
        }
        onOrder={(item) => {
          if (item.is_deal) {
            handleAddToCart(item, "Combo Deal", item.base_price, [], 1);
          } else {
            setSelectedProduct(item);
          }
        }}
      />

      {/* v82 Stage 2: Our Deals (SECOND) */}
      <DishStageShowcase
        id="deals"
        heading="Our Deals"
        subtitle="Complete Shinwari combo platters, karahi packages & cold drink bundles."
        products={allDeals.length > 0 ? allDeals : SHOWCASE_FALLBACK_PRODUCTS.filter((x) => x.is_deal)}
        paletteOffset={0}
        bgImageSrc="/images/bg-deals-stage.jpg"
        dishShape="rounded"
        actionHref="/deals"
        actionLabel="View All Deals"
        onViewDetails={(item) => setSelectedDeal(item)}
        onOrder={(item) =>
          handleAddToCart(item, "Combo Deal", item.base_price, [], 1)
        }
      />

      {/* v82 Stage 3: Chef's Signature Cuts (THIRD) */}
      <DishStageShowcase
        id="specialties"
        heading={settings.sections.specialties.title || "Chef's Signature Cuts"}
        subtitle={
          settings.sections.specialties.subtitle ||
          "Traditional namkeen dumba karahi & smoky seekh kebab."
        }
        products={specials.length > 0 ? specials : SHOWCASE_FALLBACK_PRODUCTS.filter((x) => x.is_special)}
        paletteOffset={1}
        bgImageSrc="/images/bg-charcoal-stage.jpg"
        dishShape="arch"
        onViewDetails={(item) => setSelectedProduct(item)}
        onOrder={(item) => setSelectedProduct(item)}
      />

      <DeliveryGuaranteeShowcase sla={sla} theme={theme} />

      {/* Section 4: The Shinwari Fire — Open Full-Bleed Editorial Band (Zero Boxes) */}
      <div className="shinwari-band-about w-full">
      <motion.section
        id="about"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        viewport={{ once: false, amount: 0.22 }}
        className="relative z-10 py-24 px-4 sm:px-6 mx-auto max-w-5xl text-center space-y-10"
      >
        <div className="space-y-4">
          <h2
            className={`font-display text-4xl sm:text-5xl font-bold tracking-tight ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            {settings.sections.about.title || "The Shinwari Fire"}
          </h2>
          <p
            className={`mx-auto max-w-2xl text-sm sm:text-base leading-relaxed ${
              isDark ? "text-rose-100/80" : "text-zinc-700"
            }`}
          >
            {settings.sections.about.body && settings.sections.about.body.length > 40
              ? settings.sections.about.body
              : "Born from the timeless dastarkhwan traditions of Khyber & Peshawar, every karahi at Shinwari Hotel is seared over blazing natural charcoal in heavy hand-beaten iron woks. Using only fresh hand-cut mutton, vine-ripened tomatoes, crushed black pepper, and zero artificial shortcuts, we bring the unmistakable aroma of live Shinwari fire straight to your table."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-6 max-w-2xl mx-auto py-4 border-y border-white/10">
          <div>
            <div className="text-2xl sm:text-3xl font-black text-goldSoft"><CountUpStat target={100} suffix="%" /></div>
            <div className="mt-1 text-xs opacity-75">Fresh Halal Mutton</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-goldSoft">Live</div>
            <div className="mt-1 text-xs opacity-75">Charcoal Iron Karahi</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-goldSoft"><CountUpStat target={sla.promised_minutes} suffix="m" /></div>
            <div className="mt-1 text-xs opacity-75">On-Time Guarantee</div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          {settings.sections.owner?.image_url?.trim() && (
            <img
              src={settings.sections.owner.image_url}
              alt={settings.sections.owner?.name || "Owner — Shinwari Hotel"}
              loading="lazy"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
              className="h-20 w-20 rounded-full object-cover shadow-xl ring-2 ring-amber-400/30"
            />
          )}
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-goldSoft">
            {settings.sections.owner?.role || "Founder & Host"} · {settings.sections.owner?.name || "Shinwari Hospitality"}
          </div>
          <p className={`max-w-lg text-xs sm:text-sm ${isDark ? "text-slate-300/90" : "text-zinc-600"}`}>
            {settings.sections.owner?.bio ||
              "Committed to serving honest Peshawari flavors, generous portions, and warm Pakistani hospitality every single day."}
          </p>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/about"
            className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-xs font-extrabold text-zinc-950 shadow-lg transition-transform hover:scale-105"
          >
            {settings.sections.about.cta_label || "Read Our Story & About"}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/about#mission-vision"
            className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold transition ${
              isDark
                ? "bg-white/10 hover:bg-white/20 text-white"
                : "bg-zinc-100 hover:bg-zinc-200 text-zinc-900"
            }`}
          >
            Mission &amp; Vision
          </Link>
        </div>
      </motion.section>
      </div>

      <TopVideosSection config={settings.sections.top_videos} theme={theme} />

      <HotelSections settings={settings} theme={theme} />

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
                          const effectiveProduct =
                            schedule.deal_price && schedule.deal_price > 0
                              ? { ...d, base_price: schedule.deal_price }
                              : d;
                          setSelectedProduct(effectiveProduct);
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
                          <div className="font-bold text-sm truncate">
                            {schedule.quantity && schedule.quantity > 1 ? `${schedule.quantity}× ` : ""}
                            {d.name}
                          </div>
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span>
                              {schedule.duration_days}-Day Live Deal • {hrsLeft}h left
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-goldSoft mt-1 flex items-center gap-2">
                            <span>
                              {formatRs(
                                schedule.deal_price && schedule.deal_price > 0
                                  ? schedule.deal_price
                                  : d.base_price
                              )}
                            </span>
                            {schedule.deal_price && schedule.deal_price > 0 && schedule.deal_price < d.base_price && (
                              <span className="text-[10px] line-through opacity-55">
                                {formatRs(d.base_price)}
                              </span>
                            )}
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
