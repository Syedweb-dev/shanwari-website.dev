"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { DEFAULT_SITE_SETTINGS } from "@/lib/utils";
import { SiteSettings } from "@/lib/types";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default function PrivacyPolicyPage() {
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

      <main className="pt-32 pb-20 px-4 sm:px-6 mx-auto max-w-4xl space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-goldSoft hover:text-zinc-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Menu
        </Link>

        <div className="glass-light rounded-3xl p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-goldSoft" />
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-zinc-950">
              Privacy Policy
            </h1>
          </div>

          <div className="space-y-5 text-sm text-zinc-700 leading-relaxed">
            <section>
              <h2 className="text-base font-bold text-zinc-950 mb-1.5">
                1. Information We Collect
              </h2>
              <p>
                When you place an order with {settings.hotel_name}, we collect your name, mobile number, delivery address, and optional GPS coordinates solely to prepare and deliver your food accurately.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-zinc-950 mb-1.5">
                2. GPS Location Permission
              </h2>
              <p>
                Your browser GPS pin is only requested with your explicit permission during Home Delivery checkout. It is shared strictly with the assigned rider to locate your doorstep and verify our On-Time Delivery Guarantee.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-zinc-950 mb-1.5">
                3. 5-Digit Delivery OTP & Invoice Records
              </h2>
              <p>
                Each order generates a private 5-digit OTP visible only on your tracking screen so your order cannot be handed to the wrong person. Digital invoice snapshots are retained securely for billing and customer support.
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-zinc-950 mb-1.5">
                4. Contact Us
              </h2>
              <p>
                For any questions regarding your order data or privacy, contact us at{" "}
                <span className="text-goldSoft font-semibold">
                  {settings.phone_number}
                </span>
                .
              </p>
            </section>
          </div>
        </div>
      </main>

      <Footer settings={settings} />
    </div>
  );
}
