"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  Plus,
  Trash2,
  Upload,
  ShieldCheck,
  Users,
  Receipt,
  Layout,
  Utensils,
  LogOut,
  Download,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { uploadToCloudinary } from "@/lib/cloudinary";
import {
  Category,
  InvoiceData,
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

export default function AdminPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<"cms" | "menu" | "sla" | "riders" | "reports">(
    "cms"
  );
  const [statusMsg, setStatusMsg] = useState("");

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  // New Category & Product Form
  const [newCatName, setNewCatName] = useState("");
  const [newHeroImgUrl, setNewHeroImgUrl] = useState("");
  const [prodForm, setProdForm] = useState({
    name: "",
    description: "",
    category_id: "",
    base_price: "",
    image_url: "",
    is_special: false,
    is_deal: false,
    deal_badge: "",
  });
  const [enableVariations, setEnableVariations] = useState(false);
  const [variationsList, setVariationsList] = useState<ProductOption[]>([
    { label: "Half", price: 0 },
    { label: "Full", price: 0 },
  ]);
  const [enableAddons, setEnableAddons] = useState(false);
  const [addonsList, setAddonsList] = useState<ProductOption[]>([
    { label: "Roghni Naan", price: 80 },
  ]);

  // New Rider Form
  const [riderForm, setRiderForm] = useState({
    name: "",
    phone: "",
    pin_code: "",
  });

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUserEmail(data.user.email || "Admin");
    });
  }, []);

  const loadAll = async () => {
    const [sRes, slaRes, catRes, prodRes, ridRes, ordRes] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("products").select("*").order("sort_order"),
      supabase.from("riders").select("*").order("created_at"),
      supabase
        .from("orders")
        .select("*, invoices(*)")
        .order("ordered_at", { ascending: false })
        .limit(200),
    ]);
    if (sRes.data) setSettings(sRes.data as SiteSettings);
    if (slaRes.data) setSla(slaRes.data as SlaSettings);
    if (catRes.data) setCategories(catRes.data as Category[]);
    if (prodRes.data) setProducts(prodRes.data as Product[]);
    if (ridRes.data) setRiders(ridRes.data as Rider[]);
    if (ordRes.data) setOrders(ordRes.data as OrderRecord[]);
  };

  useEffect(() => {
    if (userEmail) loadAll();
  }, [userEmail]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 4000);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setAuthError(error.message);
    else setUserEmail(data.user?.email || "Admin");
  };

  const saveCmsSettings = async () => {
    const { error } = await supabase
      .from("site_settings")
      .upsert({ ...settings, id: 1, updated_at: new Date().toISOString() });
    if (error) notify(`Error: ${error.message}`);
    else notify("CMS & Site Sections saved live!");
  };

  const saveSlaSettings = async () => {
    const { error } = await supabase
      .from("sla_settings")
      .upsert({ ...sla, id: 1, updated_at: new Date().toISOString() });
    if (error) notify(`Error: ${error.message}`);
    else notify("On-Time Guarantee SLA settings updated!");
  };

  const handleImageUpload = async (
    file: File,
    onUrl: (url: string) => void
  ) => {
    try {
      notify("Compressing WebP & uploading...");
      const url = await uploadToCloudinary(file);
      onUrl(url);
      notify("Image uploaded!");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const parseOptions = (text: string): ProductOption[] => {
    return text
      .split(",")
      .map((pair) => pair.trim())
      .filter(Boolean)
      .map((pair) => {
        const [label, price] = pair.split(":");
        return { label: label?.trim() || "", price: Number(price) || 0 };
      })
      .filter((o) => o.label);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await supabase.from("categories").insert({ name: newCatName.trim(), slug });
    setNewCatName("");
    loadAll();
    notify("Category added!");
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodForm.name.trim() || !prodForm.base_price) return;
    const cleanVariations = enableVariations
      ? variationsList.filter((v) => v.label.trim() && Number(v.price) > 0)
      : [];
    const cleanAddons = enableAddons
      ? addonsList.filter((a) => a.label.trim() && Number(a.price) >= 0)
      : [];
    const { error } = await supabase.from("products").insert({
      name: prodForm.name.trim(),
      description: prodForm.description.trim(),
      category_id: prodForm.category_id || null,
      base_price: Number(prodForm.base_price),
      image_url: prodForm.image_url.trim(),
      is_special: prodForm.is_special,
      is_deal: prodForm.is_deal,
      deal_badge: prodForm.deal_badge.trim(),
      variations: cleanVariations,
      addons: cleanAddons,
      is_available: true,
    });
    if (error) notify(error.message);
    else {
      setProdForm({ ...prodForm, name: "", description: "", base_price: "", image_url: "", deal_badge: "" });
      loadAll();
      notify("Dish added to live menu!");
    }
  };

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riderForm.name || !riderForm.phone || riderForm.pin_code.length !== 4) {
      notify("Enter rider name, phone, and exact 4-digit PIN.");
      return;
    }
    const { error } = await supabase.from("riders").insert(riderForm);
    if (error) notify(error.message);
    else {
      setRiderForm({ name: "", phone: "", pin_code: "" });
      loadAll();
      notify("Rider added!");
    }
  };

  const getInvoice = (o: OrderRecord): InvoiceData | undefined => {
    if (!o.invoices) return o.invoice;
    return Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
  };

  const exportCsv = () => {
    const rows = [
      ["Order#", "Invoice#", "Type", "Status", "Customer", "Total", "BillingStatus", "Date"],
      ...orders.map((o) => {
        const inv = getInvoice(o);
        return [
          o.order_number,
          inv?.invoice_number || "",
          o.order_type,
          o.status,
          o.customer_name,
          inv?.grand_total || 0,
          inv?.billing_status || "",
          o.ordered_at,
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `shinwari-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="glass-panel max-w-sm w-full rounded-3xl p-7 space-y-4"
        >
          <h1 className="font-display text-2xl font-bold text-white">
            Admin Control Login
          </h1>
          <input
            type="email"
            required
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white"
          />
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-ember hover:bg-emberHover py-3 text-sm font-semibold text-white"
          >
            Sign In to Admin CMS
          </button>
        </form>
      </div>
    );
  }

  const deliveredOrders = orders.filter((o) => o.status === "delivered");
  const totalSales = deliveredOrders.reduce((sum, o) => {
    const inv = getInvoice(o);
    if (!inv || inv.billing_status === "free_late_guarantee") return sum;
    return sum + Number(inv.grand_total);
  }, 0);
  const lateFreeCount = deliveredOrders.filter(
    (o) => o.late_guarantee_triggered
  ).length;

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="glass-panel rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Shinwari Operations & CMS
            </span>
            <h1 className="font-display text-2xl font-bold text-white">
              Admin Panel
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {statusMsg && (
              <span className="rounded-xl bg-emerald-500/20 border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-300">
                {statusMsg}
              </span>
            )}
            <button
              onClick={async () => {
                await supabase.auth.signOut();
                setUserEmail(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl glass-pill px-4 py-2 text-xs text-zinc-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: "cms", label: "Site & Sections CMS", icon: Layout },
            { id: "menu", label: "Menu & Rate List", icon: Utensils },
            { id: "sla", label: "On-Time Guarantee", icon: ShieldCheck },
            { id: "riders", label: "Riders", icon: Users },
            { id: "reports", label: "Billing & Z-Report", icon: Receipt },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                  tab === t.id
                    ? "bg-ember text-white"
                    : "glass-pill text-zinc-300 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STRUCTURED SECTION CMS */}
        {tab === "cms" && (
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-xl font-bold text-white">
              General Info, Logo, Hero & Buttons
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="text-xs text-zinc-400">Hotel Name</label>
                <input
                  value={settings.hotel_name}
                  onChange={(e) =>
                    setSettings({ ...settings, hotel_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Phone Number</label>
                <input
                  value={settings.phone_number}
                  onChange={(e) =>
                    setSettings({ ...settings, phone_number: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Logo URL (or Upload)</label>
                <div className="mt-1 flex gap-2">
                  <input
                    value={settings.logo_url || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, logo_url: e.target.value })
                    }
                    placeholder="https://..."
                    className="flex-1 rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                  />
                  <label className="cursor-pointer rounded-xl glass-pill px-3.5 flex items-center gap-1.5 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f)
                          handleImageUpload(f, (url) =>
                            setSettings({ ...settings, logo_url: url })
                          );
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="text-xs text-zinc-400">Store Status</label>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      is_store_open: !settings.is_store_open,
                    })
                  }
                  className={`mt-1 w-full rounded-xl py-2.5 font-semibold text-xs ${
                    settings.is_store_open
                      ? "bg-emerald-600 text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {settings.is_store_open
                    ? "KITCHEN OPEN (Accepting Orders)"
                    : "KITCHEN CLOSED"}
                </button>
              </div>
            </div>

            {/* Logo Upload / URL */}
            <div className="border-t border-white/10 pt-5 space-y-2 text-sm">
              <h3 className="font-semibold text-goldSoft">Brand Logo</h3>
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={settings.logo_url || "/images/shinwari-logo.jpg"}
                  alt="Logo"
                  className="h-12 w-12 rounded-full object-cover border border-gold/40"
                />
                <input
                  value={settings.logo_url}
                  onChange={(e) =>
                    setSettings({ ...settings, logo_url: e.target.value })
                  }
                  placeholder="Logo Image URL (or Upload)"
                  className="flex-1 min-w-[200px] rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <label className="cursor-pointer rounded-xl glass-pill px-4 py-2.5 flex items-center gap-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" /> Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        handleImageUpload(f, (url) =>
                          setSettings({ ...settings, logo_url: url })
                        );
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-white/10 pt-5 space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-goldSoft">Hero Section</h3>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          hero: {
                            ...settings.sections.hero,
                            media_mode: "slideshow",
                          },
                        },
                      })
                    }
                    className={`rounded-xl px-3 py-1.5 font-semibold ${
                      settings.sections.hero.media_mode !== "video"
                        ? "bg-emerald-600 text-white"
                        : "glass-pill text-zinc-400"
                    }`}
                  >
                    Slideshow (Unlimited Photos)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          hero: {
                            ...settings.sections.hero,
                            media_mode: "video",
                          },
                        },
                      })
                    }
                    className={`rounded-xl px-3 py-1.5 font-semibold ${
                      settings.sections.hero.media_mode === "video"
                        ? "bg-emerald-600 text-white"
                        : "glass-pill text-zinc-400"
                    }`}
                  >
                    Hero Video Mode
                  </button>
                </div>
              </div>

              {settings.sections.hero.media_mode === "video" ? (
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-400">
                    Hero Background Video URL (.mp4)
                  </label>
                  <input
                    value={settings.sections.hero.video_url || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          hero: {
                            ...settings.sections.hero,
                            video_url: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="https://.../shinwari-hero.mp4"
                    className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                  />
                </div>
              ) : (
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">
                    Hero Slideshow Photos (Zoom-In / Zoom-Out Auto Transitions)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(settings.sections.hero.images || []).map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-xl overflow-hidden border border-white/15 bg-black/40 aspect-video group"
                      >
                        <img
                          src={imgUrl}
                          alt={`Hero ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updated = settings.sections.hero.images.filter(
                              (_, i) => i !== idx
                            );
                            setSettings({
                              ...settings,
                              sections: {
                                ...settings.sections,
                                hero: {
                                  ...settings.sections.hero,
                                  images: updated,
                                },
                              },
                            });
                          }}
                          className="absolute top-1.5 right-1.5 rounded-lg bg-red-600/90 p-1 text-white opacity-90 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={newHeroImgUrl}
                      onChange={(e) => setNewHeroImgUrl(e.target.value)}
                      placeholder="Paste Image URL..."
                      className="flex-1 min-w-[180px] rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newHeroImgUrl.trim()) return;
                        setSettings({
                          ...settings,
                          sections: {
                            ...settings.sections,
                            hero: {
                              ...settings.sections.hero,
                              images: [
                                ...(settings.sections.hero.images || []),
                                newHeroImgUrl.trim(),
                              ],
                            },
                          },
                        });
                        setNewHeroImgUrl("");
                      }}
                      className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-semibold text-white"
                    >
                      + Add URL
                    </button>
                    <label className="cursor-pointer rounded-xl bg-ember hover:bg-emberHover px-3.5 py-2 flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Upload className="h-3.5 w-3.5" /> Upload Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f)
                            handleImageUpload(f, (url) =>
                              setSettings((prev) => ({
                                ...prev,
                                sections: {
                                  ...prev.sections,
                                  hero: {
                                    ...prev.sections.hero,
                                    images: [...(prev.sections.hero.images || []), url],
                                  },
                                },
                              }))
                            );
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}

              <input
                value={settings.sections.hero.headline}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sections: {
                      ...settings.sections,
                      hero: {
                        ...settings.sections.hero,
                        headline: e.target.value,
                      },
                    },
                  })
                }
                placeholder="Hero Headline"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
              />
              <textarea
                rows={2}
                value={settings.sections.hero.subheadline}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sections: {
                      ...settings.sections,
                      hero: {
                        ...settings.sections.hero,
                        subheadline: e.target.value,
                      },
                    },
                  })
                }
                placeholder="Hero Subheadline"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={settings.sections.hero.primary_cta_label}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: {
                          ...settings.sections.hero,
                          primary_cta_label: e.target.value,
                        },
                      },
                    })
                  }
                  placeholder="Primary Button Label"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <input
                  value={settings.sections.hero.primary_cta_url}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: {
                          ...settings.sections.hero,
                          primary_cta_url: e.target.value,
                        },
                      },
                    })
                  }
                  placeholder="Primary Button URL"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={settings.sections.hero.secondary_cta_label}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: {
                          ...settings.sections.hero,
                          secondary_cta_label: e.target.value,
                        },
                      },
                    })
                  }
                  placeholder="Secondary Button Label (e.g. Live Deals)"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <input
                  value={settings.sections.hero.secondary_cta_url}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: {
                          ...settings.sections.hero,
                          secondary_cta_url: e.target.value,
                        },
                      },
                    })
                  }
                  placeholder="Secondary Button URL (e.g. #deals)"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-5 space-y-2 text-sm">
              <div className="font-semibold text-goldSoft">
                Full Menu Card Image / PDF URL (Optional)
              </div>
              <p className="text-xs text-zinc-400">
                Upload your designed menu card image or paste a PDF link so customers can download it directly. If left empty, customers can still save a clean printable PDF of your live menu.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={settings.sections.menu_download_url || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        menu_download_url: e.target.value,
                      },
                    })
                  }
                  placeholder="Menu Card Image / PDF URL (or Upload)"
                  className="flex-1 min-w-[200px] rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <label className="cursor-pointer rounded-xl glass-pill px-4 py-2.5 flex items-center gap-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" /> Upload Menu Card
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        handleImageUpload(f, (url) =>
                          setSettings((prev) => ({
                            ...prev,
                            sections: {
                              ...prev.sections,
                              menu_download_url: url,
                            },
                          }))
                        );
                    }}
                  />
                </label>
              </div>
            </div>

            <button
              onClick={saveCmsSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-ember hover:bg-emberHover px-6 py-3 text-sm font-semibold text-white"
            >
              <Save className="h-4 w-4" /> Save CMS Changes
            </button>
          </div>
        )}

        {/* TAB 2: MENU & RATE LIST */}
        {tab === "menu" && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddCategory}
              className="glass-panel rounded-3xl p-6 flex flex-wrap items-center gap-3"
            >
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New Category (e.g. Karahi, Charcoal BBQ, Tandoor)"
                className="flex-1 min-w-[220px] rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-ember px-5 py-2.5 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Add Category
              </button>
            </form>

            <form
              onSubmit={handleAddProduct}
              className="glass-panel rounded-3xl p-6 space-y-4 text-sm"
            >
              <h3 className="font-display text-xl font-bold text-white">
                Add New Dish
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={prodForm.name}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, name: e.target.value })
                  }
                  placeholder="Dish Name (e.g. Mutton Shinwari Karahi)"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <select
                  value={prodForm.category_id}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, category_id: e.target.value })
                  }
                  className="rounded-xl bg-charcoal border border-white/10 px-4 py-2.5 text-white"
                >
                  <option value="">Select Category...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  value={prodForm.base_price}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, base_price: e.target.value })
                  }
                  placeholder="Base Price (Rs.)"
                  className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>

              <input
                value={prodForm.description}
                onChange={(e) =>
                  setProdForm({ ...prodForm, description: e.target.value })
                }
                placeholder="Short description..."
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
              />

              <div className="flex gap-2">
                <input
                  value={prodForm.image_url}
                  onChange={(e) =>
                    setProdForm({ ...prodForm, image_url: e.target.value })
                  }
                  placeholder="Dish Image URL (or Upload to Cloudinary)"
                  className="flex-1 rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
                <label className="cursor-pointer rounded-xl glass-pill px-4 flex items-center gap-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        handleImageUpload(f, (url) =>
                          setProdForm({ ...prodForm, image_url: url })
                        );
                    }}
                  />
                </label>
              </div>

              {/* Toggleable Variations & Add-ons Builders */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Variations Toggle Card */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white text-xs">
                        Variations (Half / Full)
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Optional size/portion rates for this dish
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEnableVariations((v) => !v)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        enableVariations
                          ? "bg-emerald-600 text-white"
                          : "glass-pill text-zinc-400 hover:text-white"
                      }`}
                    >
                      {enableVariations ? "ON" : "OFF"}
                    </button>
                  </div>

                  {enableVariations && (
                    <div className="space-y-2 pt-1">
                      {variationsList.map((v, idx) => (
                        <div key={idx} className="flex gap-2 items-center">
                          <input
                            value={v.label}
                            onChange={(e) => {
                              const next = [...variationsList];
                              next[idx] = { ...next[idx], label: e.target.value };
                              setVariationsList(next);
                            }}
                            placeholder="e.g. Half / 1 Kg"
                            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="number"
                            value={v.price || ""}
                            onChange={(e) => {
                              const next = [...variationsList];
                              next[idx] = { ...next[idx], price: Number(e.target.value) };
                              setVariationsList(next);
                            }}
                            placeholder="Rs."
                            className="w-24 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVariationsList(variationsList.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-zinc-400 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setVariationsList([...variationsList, { label: "", price: 0 }])
                        }
                        className="inline-flex items-center gap-1 rounded-xl glass-pill px-3 py-1.5 text-[11px] font-semibold text-goldSoft hover:bg-white/10"
                      >
                        <Plus className="h-3 w-3" /> Add Variation
                      </button>
                    </div>
                  )}
                </div>

                {/* Add-ons Toggle Card */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white text-xs">
                        Extra Add-ons (Naan / Raita / Drinks)
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Turn ON only if this dish needs extra items
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEnableAddons((v) => !v)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        enableAddons
                          ? "bg-emerald-600 text-white"
                          : "glass-pill text-zinc-400 hover:text-white"
                      }`}
                    >
                      {enableAddons ? "ON" : "OFF"}
                    </button>
                  </div>

                  {enableAddons && (
                    <div className="space-y-2 pt-1">
                      {addonsList.map((a, idx) => (
                        <div key={idx} className="flex gap-2 items-center">
                          <input
                            value={a.label}
                            onChange={(e) => {
                              const next = [...addonsList];
                              next[idx] = { ...next[idx], label: e.target.value };
                              setAddonsList(next);
                            }}
                            placeholder="e.g. Roghni Naan"
                            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                          <input
                            type="number"
                            value={a.price || ""}
                            onChange={(e) => {
                              const next = [...addonsList];
                              next[idx] = { ...next[idx], price: Number(e.target.value) };
                              setAddonsList(next);
                            }}
                            placeholder="Rs."
                            className="w-24 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAddonsList(addonsList.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-zinc-400 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setAddonsList([...addonsList, { label: "", price: 0 }])
                        }
                        className="inline-flex items-center gap-1 rounded-xl glass-pill px-3 py-1.5 text-[11px] font-semibold text-goldSoft hover:bg-white/10"
                      >
                        <Plus className="h-3 w-3" /> Add Extra Item
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prodForm.is_special}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, is_special: e.target.checked })
                    }
                  />
                  Mark as Chef&apos;s Special
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prodForm.is_deal}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, is_deal: e.target.checked })
                    }
                  />
                  Show in Today&apos;s Live Deals
                </label>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-ember hover:bg-emberHover px-6 py-3 text-xs font-semibold text-white"
              >
                Save Dish to Menu
              </button>
            </form>

            {/* Existing Products List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-xs text-goldSoft">
                      {formatRs(p.base_price)}
                    </div>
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
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        p.is_available
                          ? "bg-emerald-600/30 text-emerald-300"
                          : "bg-zinc-700 text-zinc-400"
                      }`}
                    >
                      {p.is_available ? "Available" : "Off"}
                    </button>
                    <button
                      onClick={async () => {
                        await supabase.from("products").delete().eq("id", p.id);
                        loadAll();
                      }}
                      className="p-2 text-zinc-400 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: ON-TIME GUARANTEE SLA */}
        {tab === "sla" && (
          <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">
                On-Time Delivery Guarantee Controls
              </h2>
              <button
                onClick={() =>
                  setSla({ ...sla, guarantee_enabled: !sla.guarantee_enabled })
                }
                className={`rounded-xl px-4 py-2 text-xs font-bold ${
                  sla.guarantee_enabled
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-600 text-white"
                }`}
              >
                {sla.guarantee_enabled ? "GUARANTEE: ON" : "GUARANTEE: PAUSED"}
              </button>
            </div>

            <div>
              <label className="text-xs text-zinc-400">
                Custom Banner Message When Guarantee is OFF
              </label>
              <input
                value={sla.off_banner_message}
                onChange={(e) =>
                  setSla({ ...sla, off_banner_message: e.target.value })
                }
                className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs text-zinc-400">
                  Promised Minutes
                </label>
                <input
                  type="number"
                  value={sla.promised_minutes}
                  onChange={(e) =>
                    setSla({ ...sla, promised_minutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Max Radius (km)</label>
                <input
                  type="number"
                  value={sla.max_radius_km}
                  onChange={(e) =>
                    setSla({ ...sla, max_radius_km: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">
                  Max Order Cap (Rs.)
                </label>
                <input
                  type="number"
                  value={sla.max_order_cap}
                  onChange={(e) =>
                    setSla({ ...sla, max_order_cap: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-white"
                />
              </div>
            </div>

            <button
              onClick={saveSlaSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-ember hover:bg-emberHover px-6 py-3 text-xs font-semibold text-white"
            >
              <Save className="h-4 w-4" /> Save SLA Rules
            </button>
          </div>
        )}

        {/* TAB 4: RIDERS */}
        {tab === "riders" && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddRider}
              className="glass-panel rounded-3xl p-6 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                required
                placeholder="Rider Name"
                value={riderForm.name}
                onChange={(e) =>
                  setRiderForm({ ...riderForm, name: e.target.value })
                }
                className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
              />
              <input
                required
                placeholder="Phone Number"
                value={riderForm.phone}
                onChange={(e) =>
                  setRiderForm({ ...riderForm, phone: e.target.value })
                }
                className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
              />
              <input
                required
                maxLength={4}
                placeholder="4-Digit PIN"
                value={riderForm.pin_code}
                onChange={(e) =>
                  setRiderForm({ ...riderForm, pin_code: e.target.value })
                }
                className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-ember text-xs font-semibold text-white py-2.5"
              >
                Add Rider
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {riders.map((r) => (
                <div
                  key={r.id}
                  className="glass-panel rounded-2xl p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold text-white">{r.name}</div>
                    <div className="text-xs text-zinc-400">
                      {r.phone} • PIN: {r.pin_code}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        await supabase
                          .from("riders")
                          .update({ active_session_token: null })
                          .eq("id", r.id);
                        notify("Rider device login reset!");
                        loadAll();
                      }}
                      className="rounded-lg glass-pill px-2.5 py-1.5 text-[11px] font-semibold text-goldSoft hover:bg-white/10"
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
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        r.is_active
                          ? "bg-emerald-600/30 text-emerald-300"
                          : "bg-zinc-700 text-zinc-400"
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

        {/* TAB 5: BILLING & DAILY Z-REPORT */}
        {tab === "reports" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="glass-panel rounded-2xl p-5">
                <div className="text-xs text-zinc-400">Net Collected Sales</div>
                <div className="font-display text-2xl font-bold text-goldSoft mt-1">
                  {formatRs(totalSales)}
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-5">
                <div className="text-xs text-zinc-400">Delivered Orders</div>
                <div className="font-display text-2xl font-bold text-white mt-1">
                  {deliveredOrders.length}
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-5">
                <div className="text-xs text-zinc-400">Late-Free Orders</div>
                <div className="font-display text-2xl font-bold text-ember mt-1">
                  {lateFreeCount}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={exportCsv}
                className="inline-flex items-center gap-2 rounded-xl glass-pill hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-goldSoft"
              >
                <Download className="h-4 w-4" /> Export Invoices CSV
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
