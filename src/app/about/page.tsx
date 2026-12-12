"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flame, ShieldCheck, Clock, MapPin } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { DEFAULT_SITE_SETTINGS } from "@/lib/utils";
import { SiteSettings } from "@/lib/types";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default function AboutPage() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setSettings(data as SiteSettings);
      });
  }, []);

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-zinc-900">
      <Navbar settings={settings} cartCount={0} onOpenCart={() => {}} />

      <main className="pt-32 pb-20 px-4 sm:px-6 mx-auto max-w-5xl space-y-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-goldSoft hover:text-zinc-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Menu
        </Link>

        <div className="glass-light rounded-3xl overflow-hidden">
          <div className="relative h-72 sm:h-96">
            <img
              src="/images/hero-karahi.jpg"
              alt={settings.hotel_name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/40 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-goldSoft">
                Our Heritage
              </span>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-zinc-950 mt-2">
                {settings.sections.about.title}
              </h1>
            </div>
          </div>

          <div className="p-8 sm:p-12 space-y-6 text-zinc-700 leading-relaxed">
            <p className="text-base sm:text-lg text-zinc-950">
              {settings.sections.about.body}
            </p>
            <p className="text-sm sm:text-base">
              At {settings.hotel_name} in {settings.location_label}, every order is prepared fresh over live charcoal embers — never pre-cooked or reheated. Whether you order Home Delivery, Takeaway, or Pre-Order Dine-In, our kitchen tracks every second so your meal arrives piping hot.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                <Flame className="h-5 w-5 text-ember mb-2" />
                <div className="font-semibold text-zinc-950 text-sm">
                  Live Charcoal Prep
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  Fresh cuts cooked to order with traditional rock salt & tomatoes.
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                <ShieldCheck className="h-5 w-5 text-emerald-400 mb-2" />
                <div className="font-semibold text-zinc-950 text-sm">
                  On-Time Guarantee
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  Server-verified delivery timer & 5-digit OTP protection.
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                <MapPin className="h-5 w-5 text-goldSoft mb-2" />
                <div className="font-semibold text-zinc-950 text-sm">
                  {settings.sections.footer.address}
                </div>
                <div className="text-xs text-zinc-600 mt-1 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {settings.opening_time} –{" "}
                  {settings.closing_time}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer settings={settings} />
    </div>
  );
}
