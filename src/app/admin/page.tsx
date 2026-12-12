"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  UtensilsCrossed,
  ShieldCheck,
  Bike,
  BarChart3,
  LogOut,
  Upload,
  Video,
  Plus,
  Trash2,
  Save,
  Download,
  Calendar,
  MapPin,
  Sliders,
  ExternalLink,
  CheckCircle2,
  Flame,
  Clock,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  Category,
  LiveDealSchedule,
  OrderRecord,
  Product,
  ProductOption,
  Rider,
  SiteSettings,
  SlaSettings,
} from "@/lib/types";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SLA_SETTINGS,
  formatRs,
} from "@/lib/utils";
import { uploadToCloudinary, uploadVideoToCloudinary } from "@/lib/cloudinary";

type TabType = "cms" | "menu" | "sla" | "riders" | "reports";

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AdminDashboardPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<TabType>("cms");
  const [statusMsg, setStatusMsg] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  const [newCatName, setNewCatName] = useState("");
  const [newHeroImgUrl, setNewHeroImgUrl] = useState("");
  const [prodForm, setProdForm] = useState({
    name: "",
    description: "",
    category_id: "",
    base_price: 1200,
    image_url: "",
    is_special: false,
    is_deal: false,
    deal_badge: "COMBO DEAL",
  });
  const [enableVariations, setEnableVariations] = useState(false);
  const [variationsList, setVariationsList] = useState<ProductOption[]>([
    { label: "Half (500g)", price: 1200 },
    { label: "Full (1kg)", price: 2200 },
  ]);
  const [enableAddons, setEnableAddons] = useState(false);
  const [addonsList, setAddonsList] = useState<ProductOption[]>([
    { label: "Roghni Naan", price: 80 },
  ]);

  const [liveDealProductId, setLiveDealProductId] = useState("");
  const [liveDealDays, setLiveDealDays] = useState(1);

  const [riderForm, setRiderForm] = useState({ name: "", phone: "", pin_code: "" });
  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate());

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 4000);
  };

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const [sRes, slaRes, cRes, pRes, rRes, oRes] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("products").select("*").order("sort_order"),
      supabase.from("riders").select("*").order("created_at"),
      supabase
        .from("orders")
        .select("*, invoices(*)")
        .order("ordered_at", { ascending: false })
        .limit(500),
    ]);
    if (sRes.data) setSettings(sRes.data as SiteSettings);
    if (slaRes.data) setSla(slaRes.data as SlaSettings);
    if (cRes.data) setCategories(cRes.data as Category[]);
    if (pRes.data) setProducts(pRes.data as Product[]);
    if (rRes.data) setRiders(rRes.data as Rider[]);
    if (oRes.data) setOrders(oRes.data as OrderRecord[]);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setUserEmail(data.user.email);
        loadAll();
      }
    });
  }, [loadAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      return;
    }
    setUserEmail(data.user?.email || email);
    loadAll();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUserEmail(null);
  };

  const saveCmsSettings = async (overrideSettings?: SiteSettings) => {
    const target = overrideSettings || settings;
    const { error } = await supabase.from("site_settings").upsert({
      ...target,
      id: 1,
      updated_at: new Date().toISOString(),
    });
    if (error) showToast(`Error: ${error.message}`);
    else showToast("Saved successfully!");
  };

  const saveSlaSettings = async () => {
    const { error } = await supabase.from("sla_settings").upsert({
      ...sla,
      id: 1,
      updated_at: new Date().toISOString(),
    });
    if (error) showToast(`Error: ${error.message}`);
    else showToast("On-Time Guarantee SLA rules updated!");
  };

  const handleHeroVideoUpload = async (file: File) => {
    try {
      setUploadingVideo(true);
      const url = await uploadVideoToCloudinary(file);
      setSettings((s) => ({
        ...s,
        sections: {
          ...s.sections,
          hero: { ...s.sections.hero, media_mode: "video", video_url: url },
        },
      }));
      showToast("Video uploaded! Click Save All CMS Changes.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Video upload failed");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleImageUpload = async (
    file: File,
    onDone: (url: string) => void
  ) => {
    try {
      const url = await uploadToCloudinary(file);
      onDone(url);
      showToast("Image uploaded!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await supabase.from("categories").insert({ name: newCatName.trim(), slug });
    setNewCatName("");
    loadAll();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("products").insert({
      ...prodForm,
      category_id: prodForm.category_id || null,
      variations: enableVariations ? variationsList : [],
      addons: enableAddons ? addonsList : [],
      is_available: true,
    });
    if (error) showToast(error.message);
    else {
      showToast("Item added!");
      setProdForm({
        name: "",
        description: "",
        category_id: "",
        base_price: 1200,
        image_url: "",
        is_special: false,
        is_deal: false,
        deal_badge: "COMBO DEAL",
      });
      loadAll();
    }
  };

  const handleActivateLiveDeal = async () => {
    if (!liveDealProductId) return;
    const now = new Date();
    const exp = new Date(now.getTime() + liveDealDays * 24 * 60 * 60 * 1000);
    const existing = (settings.sections.live_deals || []).filter(
      (d) => d.product_id !== liveDealProductId
    );
    const nextLiveDeals: LiveDealSchedule[] = [
      ...existing,
      {
        product_id: liveDealProductId,
        duration_days: liveDealDays,
        starts_at: now.toISOString(),
        expires_at: exp.toISOString(),
      },
    ];
    const updated: SiteSettings = {
      ...settings,
      sections: { ...settings.sections, live_deals: nextLiveDeals },
    };
    setSettings(updated);
    await saveCmsSettings(updated);
  };

  const handleRemoveLiveDeal = async (productId: string) => {
    const nextLiveDeals = (settings.sections.live_deals || []).filter(
      (d) => d.product_id !== productId
    );
    const updated: SiteSettings = {
      ...settings,
      sections: { ...settings.sections, live_deals: nextLiveDeals },
    };
    setSettings(updated);
    await saveCmsSettings(updated);
  };

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("riders").insert({ ...riderForm, is_active: true });
    if (error) showToast(error.message);
    else {
      showToast("Rider added!");
      setRiderForm({ name: "", phone: "", pin_code: "" });
      loadAll();
    }
  };

  const dayOrders = useMemo(() => {
    if (!selectedDate) return orders;
    return orders.filter((o) => {
      const d = new Date(o.ordered_at);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      return iso === selectedDate;
    });
  }, [orders, selectedDate]);

  const reportMetrics = useMemo(() => {
    let sales = 0;
    let delivered = 0;
    let lateFree = 0;
    dayOrders.forEach((o) => {
      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
      if (o.status === "delivered") delivered++;
      if (inv?.billing_status === "free_late_guarantee") lateFree++;
      else if (inv && o.status !== "cancelled") sales += Number(inv.grand_total || 0);
    });
    return { sales, delivered, lateFree, total: dayOrders.length };
  }, [dayOrders]);

  const exportCsv = () => {
    const rows = [
      ["Date", "Order#", "Customer", "Type", "Status", "Total", "Billing"].join(","),
      ...dayOrders.map((o) => {
        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
        return [
          new Date(o.ordered_at).toLocaleString(),
          o.order_number,
          `"${o.customer_name}"`,
          o.order_type,
          o.status,
          inv?.grand_total || 0,
          inv?.billing_status || "unpaid",
        ].join(",");
      }),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `shinwari-z-report-${selectedDate || "all"}.csv`;
    a.click();
  };

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-[#0a0c10] text-white flex items-center justify-center p-4 relative overflow-hidden">
        <div
          className="fixed inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/images/dashboard-bg.jpg')" }}
        />
        <form
          onSubmit={handleLogin}
          className="relative z-10 glass-panel rounded-3xl p-8 max-w-md w-full space-y-5"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Executive Operations
            </span>
            <h1 className="font-display text-3xl font-bold mt-1">Admin Control Login</h1>
          </div>
          {authError && (
            <div className="rounded-xl bg-red-500/20 border border-red-400/40 p-3 text-xs text-red-200">
              {authError}
            </div>
          )}
          <input
            type="email"
            required
            placeholder="admin@shanwari.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white placeholder-zinc-400"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white placeholder-zinc-400"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-gold hover:bg-amber-300 py-3 text-sm font-extrabold text-zinc-950"
          >
            Sign In to Command Center
          </button>
        </form>
      </div>
    );
  }

  const navCfg = settings.sections.navbar || {};
  const footerCfg = settings.sections.footer;
  const activeLiveDeals = settings.sections.live_deals || [];

  return (
    <div className="min-h-screen bg-[#090b10] text-white relative">
      <div
        className="fixed inset-0 bg-cover bg-center opacity-25 pointer-events-none"
        style={{ backgroundImage: "url('/images/dashboard-bg.jpg')" }}
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        <header className="glass-panel rounded-3xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={settings.logo_url || "/images/shinwari-logo.jpg"}
              alt="Logo"
              className="h-11 w-11 rounded-2xl object-cover ring-2 ring-gold/60"
            />
            <div>
              <h1 className="font-display text-xl font-extrabold">
                {settings.hotel_name} — Command Center
              </h1>
              <p className="text-xs text-slate-400">{userEmail}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {statusMsg && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-1.5 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {statusMsg}
              </span>
            )}
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Live Site
            </Link>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 px-4 py-2 text-xs font-bold text-red-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-slate-400">Selected Day Revenue</div>
            <div className="text-2xl font-extrabold text-goldSoft mt-1">
              {formatRs(reportMetrics.sales)}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-slate-400">Selected Day Orders</div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {reportMetrics.total}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-slate-400">Active Dishes</div>
            <div className="text-2xl font-extrabold text-emerald-400 mt-1">
              {products.filter((p) => p.is_available).length}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-slate-400">Live Timed Deals</div>
            <div className="text-2xl font-extrabold text-amber-300 mt-1">
              {activeLiveDeals.filter((d) => new Date(d.expires_at).getTime() > Date.now()).length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "cms", label: "Site, Header & Map CMS", icon: LayoutDashboard },
            { id: "menu", label: "Menu, All Deals & Live Deals", icon: UtensilsCrossed },
            { id: "sla", label: "On-Time Guarantee", icon: ShieldCheck },
            { id: "riders", label: "Riders", icon: Bike },
            { id: "reports", label: "Day-Wise Z-Report", icon: BarChart3 },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as TabType)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold transition-all ${
                  active
                    ? "bg-gold text-zinc-950 shadow-lg"
                    : "glass-panel text-slate-200 hover:bg-white/15"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === "cms" && (
          <div className="space-y-6">
            <div className="glass-panel rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-goldSoft" />
                  Brand, Store Status &amp; Hero Media
                </h2>
                <button
                  onClick={() =>
                    setSettings((s) => ({ ...s, is_store_open: !s.is_store_open }))
                  }
                  className={`rounded-full px-4 py-1.5 text-xs font-extrabold ${
                    settings.is_store_open
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                      : "bg-red-500/20 text-red-300 border border-red-400/40"
                  }`}
                >
                  {settings.is_store_open ? "KITCHEN OPEN" : "KITCHEN CLOSED"}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  value={settings.hotel_name}
                  onChange={(e) => setSettings({ ...settings, hotel_name: e.target.value })}
                  placeholder="Hotel Name"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={settings.location_label}
                  onChange={(e) => setSettings({ ...settings, location_label: e.target.value })}
                  placeholder="Location Label"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={settings.phone_number}
                  onChange={(e) => setSettings({ ...settings, phone_number: e.target.value })}
                  placeholder="Phone Number"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="rounded-2xl bg-black/30 border border-white/10 p-4 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-goldSoft">
                    Hero Media Mode
                  </span>
                  <div className="flex gap-2">
                    {(["slideshow", "video"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            sections: {
                              ...s.sections,
                              hero: { ...s.sections.hero, media_mode: mode },
                            },
                          }))
                        }
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase ${
                          (settings.sections.hero.media_mode || "slideshow") === mode
                            ? "bg-gold text-zinc-950"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {settings.sections.hero.media_mode === "video" ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 rounded-xl bg-gold hover:bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-zinc-950 cursor-pointer">
                        <Video className="h-4 w-4" />
                        {uploadingVideo ? "Uploading Video..." : "Upload Hero Video (MP4/WebM)"}
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleHeroVideoUpload(f);
                          }}
                        />
                      </label>
                      {settings.sections.hero.video_url && (
                        <span className="text-xs text-emerald-300 truncate max-w-md">
                          Uploaded: {settings.sections.hero.video_url}
                        </span>
                      )}
                    </div>
                    {settings.sections.hero.video_url && (
                      <video
                        src={settings.sections.hero.video_url}
                        controls
                        muted
                        className="w-full max-h-52 rounded-2xl bg-black"
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      value={newHeroImgUrl}
                      onChange={(e) => setNewHeroImgUrl(e.target.value)}
                      placeholder="Paste Hero Image URL or upload..."
                      className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newHeroImgUrl.trim()) return;
                        setSettings((s) => ({
                          ...s,
                          sections: {
                            ...s.sections,
                            hero: {
                              ...s.sections.hero,
                              images: [...s.sections.hero.images, newHeroImgUrl.trim()],
                            },
                          },
                        }));
                        setNewHeroImgUrl("");
                      }}
                      className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold"
                    >
                      Add Image
                    </button>
                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-3 py-2 text-xs font-bold text-zinc-950 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f)
                            handleImageUpload(f, (url) =>
                              setSettings((s) => ({
                                ...s,
                                sections: {
                                  ...s.sections,
                                  hero: {
                                    ...s.sections.hero,
                                    images: [...s.sections.hero.images, url],
                                  },
                                },
                              }))
                            );
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  value={settings.sections.hero.headline}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        hero: { ...s.sections.hero, headline: e.target.value },
                      },
                    }))
                  }
                  placeholder="Hero Headline"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={settings.sections.hero.subheadline}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        hero: { ...s.sections.hero, subheadline: e.target.value },
                      },
                    }))
                  }
                  placeholder="Hero Subheadline"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={settings.sections.hero.primary_cta_label}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        hero: { ...s.sections.hero, primary_cta_label: e.target.value },
                      },
                    }))
                  }
                  placeholder="Primary CTA Label"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={settings.sections.hero.secondary_cta_label}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        hero: { ...s.sections.hero, secondary_cta_label: e.target.value },
                      },
                    }))
                  }
                  placeholder="Secondary CTA Label"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-goldSoft">
                Header &amp; Navigation Buttons Customizer
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: "menu_label", ph: "Menu Label (Menu)" },
                  { key: "deals_label", ph: "Deals Label (Deals)" },
                  { key: "about_label", ph: "About Label (About)" },
                  { key: "track_label", ph: "Track Label (Track)" },
                  { key: "order_button_label", ph: "Order Button (Order)" },
                ].map((f) => (
                  <input
                    key={f.key}
                    value={(navCfg as Record<string, string | undefined>)[f.key] || ""}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        sections: {
                          ...s.sections,
                          navbar: { ...(s.sections.navbar || {}), [f.key]: e.target.value },
                        },
                      }))
                    }
                    placeholder={f.ph}
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h3 className="font-display text-lg font-bold flex items-center gap-2 text-goldSoft">
                <MapPin className="h-5 w-5" />
                Footer &amp; Google Maps Location
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  value={footerCfg.map_link || ""}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        footer: { ...s.sections.footer, map_link: e.target.value },
                      },
                    }))
                  }
                  placeholder="Paste Google Maps Share Link (auto-embeds above footer)"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm md:col-span-2"
                />
                <input
                  value={footerCfg.address}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        footer: { ...s.sections.footer, address: e.target.value },
                      },
                    }))
                  }
                  placeholder="Restaurant Full Address"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={footerCfg.hours_label || ""}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        footer: { ...s.sections.footer, hours_label: e.target.value },
                      },
                    }))
                  }
                  placeholder="Opening Hours (e.g. 12:00 PM - 2:00 AM)"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={footerCfg.tagline}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        footer: { ...s.sections.footer, tagline: e.target.value },
                      },
                    }))
                  }
                  placeholder="Footer Tagline"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  value={footerCfg.whatsapp_number || ""}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      sections: {
                        ...s.sections,
                        footer: { ...s.sections.footer, whatsapp_number: e.target.value },
                      },
                    }))
                  }
                  placeholder="WhatsApp Number (+92300...)"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>

              <button
                onClick={() => saveCmsSettings()}
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-xs font-extrabold text-zinc-950 shadow-lg"
              >
                <Save className="h-4 w-4" />
                Save All CMS Changes
              </button>
            </div>
          </div>
        )}

        {tab === "menu" && (
          <div className="space-y-6">
            {/* Today's Live Deals Scheduler (Separate from Overall Deals) */}
            <div className="glass-panel rounded-3xl p-6 space-y-4 border border-emerald-400/25">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold flex items-center gap-2 text-emerald-300">
                    <Flame className="h-5 w-5" />
                    Today&apos;s Live Deals Scheduler (Timed Popup Button)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Yahan se kisi bhi Deal ya Dish ko 1 Day, 2 Days, 3 Days, ya 7 Days ke liye Live Deals button mein active karein.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={liveDealProductId}
                  onChange={(e) => setLiveDealProductId(e.target.value)}
                  className="rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-sm"
                >
                  <option value="">Select Deal / Dish for Live Deal...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatRs(p.base_price)})
                    </option>
                  ))}
                </select>

                <select
                  value={liveDealDays}
                  onChange={(e) => setLiveDealDays(Number(e.target.value))}
                  className="rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-sm"
                >
                  <option value={1}>1 Day (Today Only)</option>
                  <option value={2}>2 Days</option>
                  <option value={3}>3 Days</option>
                  <option value={7}>7 Days (1 Week)</option>
                </select>

                <button
                  type="button"
                  onClick={handleActivateLiveDeal}
                  disabled={!liveDealProductId}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-4 py-2.5 text-xs font-extrabold text-zinc-950"
                >
                  Activate in Live Deals
                </button>
              </div>

              {activeLiveDeals.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {activeLiveDeals.map((ld) => {
                    const p = products.find((x) => x.id === ld.product_id);
                    const expired = new Date(ld.expires_at).getTime() <= Date.now();
                    return (
                      <div
                        key={ld.product_id}
                        className="rounded-2xl bg-black/35 border border-white/10 p-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-sm">{p?.name || "Dish"}</div>
                          <div className="text-[11px] text-emerald-300 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {expired
                              ? "Expired"
                              : `${ld.duration_days} Day(s) • Ends ${new Date(
                                  ld.expires_at
                                ).toLocaleDateString()}`}
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveLiveDeal(ld.product_id)}
                          className="rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold text-red-300"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <form onSubmit={handleAddCategory} className="glass-panel rounded-3xl p-5 flex gap-3">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New Category Name (e.g. Combo Deals, Mutton Karahi)"
                className="flex-1 rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-5 py-2.5 text-xs font-extrabold text-zinc-950"
              >
                <Plus className="h-4 w-4" />
                Add Category
              </button>
            </form>

            <form onSubmit={handleAddProduct} className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold">Add New Dish or Overall Combo Deal</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  placeholder="Dish or Deal Package Name"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="number"
                  required
                  value={prodForm.base_price}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, base_price: Number(e.target.value) })
                  }
                  placeholder="Base Price (Rs)"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <select
                  value={prodForm.category_id}
                  onChange={(e) => setProdForm({ ...prodForm, category_id: e.target.value })}
                  className="rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-sm"
                >
                  <option value="">Select Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                placeholder="Description (e.g. 1kg Karahi + 4 Naan + 1.5L Drink)"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <div className="flex flex-wrap items-center gap-3">
                <input
                  value={prodForm.image_url}
                  onChange={(e) => setProdForm({ ...prodForm, image_url: e.target.value })}
                  placeholder="Dish Image URL"
                  className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
                <label className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold cursor-pointer">
                  <Upload className="h-4 w-4" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, (url) => setProdForm({ ...prodForm, image_url: url }));
                    }}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prodForm.is_deal}
                    onChange={(e) => setProdForm({ ...prodForm, is_deal: e.target.checked })}
                  />
                  Show in All Deals Section (Overall Combo Deal)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prodForm.is_special}
                    onChange={(e) => setProdForm({ ...prodForm, is_special: e.target.checked })}
                  />
                  Chef&apos;s Signature Cut
                </label>
                <button
                  type="button"
                  onClick={() => setEnableVariations((v) => !v)}
                  className={`rounded-full px-3 py-1 font-bold ${
                    enableVariations ? "bg-gold text-zinc-950" : "bg-white/10"
                  }`}
                >
                  Variations: {enableVariations ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() => setEnableAddons((v) => !v)}
                  className={`rounded-full px-3 py-1 font-bold ${
                    enableAddons ? "bg-gold text-zinc-950" : "bg-white/10"
                  }`}
                >
                  Add-ons: {enableAddons ? "ON" : "OFF"}
                </button>
              </div>

              {enableVariations && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {variationsList.map((v, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input
                        value={v.label}
                        onChange={(e) => {
                          const next = [...variationsList];
                          next[idx].label = e.target.value;
                          setVariationsList(next);
                        }}
                        className="flex-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        value={v.price}
                        onChange={(e) => {
                          const next = [...variationsList];
                          next[idx].price = Number(e.target.value);
                          setVariationsList(next);
                        }}
                        className="w-24 rounded-xl bg-white/10 px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              {enableAddons && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {addonsList.map((a, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input
                        value={a.label}
                        onChange={(e) => {
                          const next = [...addonsList];
                          next[idx].label = e.target.value;
                          setAddonsList(next);
                        }}
                        className="flex-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        value={a.price}
                        onChange={(e) => {
                          const next = [...addonsList];
                          next[idx].price = Number(e.target.value);
                          setAddonsList(next);
                        }}
                        className="w-24 rounded-xl bg-white/10 px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              <button
                type="submit"
                className="rounded-full bg-gold hover:bg-amber-300 px-6 py-2.5 text-xs font-extrabold text-zinc-950"
              >
                Add to Menu / All Deals
              </button>
            </form>

            <div className="glass-panel rounded-3xl p-6 space-y-3">
              <h3 className="font-display text-lg font-bold">Existing Dishes &amp; Deals ({products.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">
                        {p.name}{" "}
                        {p.is_deal && (
                          <span className="ml-1.5 text-[10px] text-goldSoft uppercase">
                            [All Deals]
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-goldSoft">{formatRs(p.base_price)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={async () => {
                          await supabase
                            .from("products")
                            .update({ is_available: !p.is_available })
                            .eq("id", p.id);
                          loadAll();
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                          p.is_available
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-zinc-700 text-zinc-300"
                        }`}
                      >
                        {p.is_available ? "Available" : "Off"}
                      </button>
                      <button
                        onClick={async () => {
                          await supabase.from("products").delete().eq("id", p.id);
                          loadAll();
                        }}
                        className="p-1.5 rounded-full bg-red-500/20 text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "sla" && (
          <div className="glass-panel rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h2 className="font-display text-xl font-bold">On-Time Guarantee SLA Control</h2>
              <button
                onClick={() => setSla({ ...sla, guarantee_enabled: !sla.guarantee_enabled })}
                className={`rounded-full px-5 py-2 text-xs font-extrabold ${
                  sla.guarantee_enabled
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                    : "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                }`}
              >
                {sla.guarantee_enabled ? "GUARANTEE ACTIVE" : "GUARANTEE PAUSED (OFF)"}
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-300">
                Custom Message When Guarantee is OFF (Peak Rush / Weather Notice)
              </label>
              <input
                value={sla.off_banner_message}
                onChange={(e) => setSla({ ...sla, off_banner_message: e.target.value })}
                placeholder="e.g. Peak Rush Hours: Delivery may take 45-55 mins"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-slate-400">Promised Minutes</label>
                <input
                  type="number"
                  value={sla.promised_minutes}
                  onChange={(e) =>
                    setSla({ ...sla, promised_minutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Max Radius (km)</label>
                <input
                  type="number"
                  value={sla.max_radius_km}
                  onChange={(e) => setSla({ ...sla, max_radius_km: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Max Order Cap (Rs.)</label>
                <input
                  type="number"
                  value={sla.max_order_cap}
                  onChange={(e) => setSla({ ...sla, max_order_cap: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <button
              onClick={saveSlaSettings}
              className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-xs font-extrabold text-zinc-950"
            >
              <Save className="h-4 w-4" />
              Save SLA Rules
            </button>
          </div>
        )}

        {tab === "riders" && (
          <div className="space-y-6">
            <form onSubmit={handleAddRider} className="glass-panel rounded-3xl p-6 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                required
                value={riderForm.name}
                onChange={(e) => setRiderForm({ ...riderForm, name: e.target.value })}
                placeholder="Rider Name"
                className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <input
                required
                value={riderForm.phone}
                onChange={(e) => setRiderForm({ ...riderForm, phone: e.target.value })}
                placeholder="Phone"
                className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <input
                required
                value={riderForm.pin_code}
                onChange={(e) => setRiderForm({ ...riderForm, pin_code: e.target.value })}
                placeholder="4-Digit PIN"
                className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-gold hover:bg-amber-300 text-xs font-extrabold text-zinc-950 py-2.5"
              >
                Add Rider
              </button>
            </form>

            <div className="glass-panel rounded-3xl p-6 space-y-3">
              {riders.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">{r.name}</div>
                    <div className="text-xs text-slate-400">{r.phone}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={async () => {
                        await supabase
                          .from("riders")
                          .update({ active_session_token: null })
                          .eq("id", r.id);
                        showToast(`Session reset for ${r.name}`);
                      }}
                      className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold"
                    >
                      Reset Login
                    </button>
                    <button
                      onClick={async () => {
                        await supabase
                          .from("riders")
                          .update({ is_active: !r.is_active })
                          .eq("id", r.id);
                        loadAll();
                      }}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        r.is_active ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-700"
                      }`}
                    >
                      {r.is_active ? "Active" : "Disabled"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "reports" && (
          <div className="glass-panel rounded-3xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-goldSoft" />
                  Day-Wise Billing &amp; Z-Report
                </h2>
                <p className="text-xs text-slate-400">
                  Har din ka hisaab 0 se start hota hai — date select karke daily report dekhein.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setSelectedDate(todayIsoDate())}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    selectedDate === todayIsoDate() ? "bg-gold text-zinc-950" : "bg-white/10"
                  }`}
                >
                  Today
                </button>
                <button
                  onClick={() => setSelectedDate("")}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    selectedDate === "" ? "bg-gold text-zinc-950" : "bg-white/10"
                  }`}
                >
                  All Dates
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs text-white"
                />
                <button
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1.5 text-xs font-bold text-emerald-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4">
                <div className="text-xs text-slate-400">Day Net Collected Sales</div>
                <div className="text-2xl font-extrabold text-goldSoft mt-1">
                  {formatRs(reportMetrics.sales)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4">
                <div className="text-xs text-slate-400">Delivered Orders</div>
                <div className="text-2xl font-extrabold text-emerald-400 mt-1">
                  {reportMetrics.delivered}
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-4">
                <div className="text-xs text-slate-400">Late-Free Orders</div>
                <div className="text-2xl font-extrabold text-amber-300 mt-1">
                  {reportMetrics.lateFree}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 pr-4">Order #</th>
                    <th className="py-2.5 pr-4">Time</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {dayOrders.map((o) => {
                    const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
                    return (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-4 font-bold">#{o.order_number}</td>
                        <td className="py-2.5 pr-4 text-slate-400">
                          {new Date(o.ordered_at).toLocaleTimeString()}
                        </td>
                        <td className="py-2.5 pr-4">{o.customer_name}</td>
                        <td className="py-2.5 pr-4 uppercase">{o.order_type}</td>
                        <td className="py-2.5 pr-4 capitalize">{o.status.replace(/_/g, " ")}</td>
                        <td className="py-2.5 text-right font-bold text-goldSoft">
                          {formatRs(inv?.grand_total || 0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
