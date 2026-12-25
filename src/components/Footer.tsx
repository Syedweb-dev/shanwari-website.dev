"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Clock,
  ExternalLink,
  MessageCircle,
  Instagram,
  Facebook,
  AlertCircle,
  CheckCircle2,
  Send,
} from "lucide-react";
import { SiteSettings } from "@/lib/types";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

function buildGoogleMapsEmbedUrl(
  mapLink?: string,
  fallbackAddress?: string
): string | null {
  const raw = (mapLink || "").trim();
  const fallback = (fallbackAddress || "").trim();
  const query = raw || fallback;
  if (!query) return null;

  if (query.includes("google.com/maps/embed")) return query;

  const atMatch = query.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return `https://maps.google.com/maps?q=${atMatch[1]},${atMatch[2]}&z=15&output=embed`;
  }

  const qMatch = query.match(/[?&]q=([^&]+)/);
  if (qMatch) {
    return `https://maps.google.com/maps?q=${qMatch[1]}&z=15&output=embed`;
  }

  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
}

export default function Footer({
  settings,
  theme = "dark",
}: {
  settings: SiteSettings;
  theme?: "dark" | "light";
}) {
  const isDark = theme === "dark";
  const footer = settings.sections.footer;
  const mapLink = footer.map_link?.trim();
  const embedUrl = buildGoogleMapsEmbedUrl(mapLink, footer.address);
  const directMapUrl =
    mapLink ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      footer.address || settings.location_label
    )}`;
  const hoursText =
    footer.hours_label?.trim() || `${settings.opening_time} – ${settings.closing_time}`;

  const [compName, setCompName] = useState("");
  const [compPhone, setCompPhone] = useState("");
  const [compOrder, setCompOrder] = useState("");
  const [compMsg, setCompMsg] = useState("");
  const [compSubmitting, setCompSubmitting] = useState(false);
  const [compTicket, setCompTicket] = useState<string | null>(null);

  const whatsappNum = (footer.whatsapp_number || settings.phone_number || "").replace(/[^0-9]/g, "");

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || !compPhone.trim() || !compMsg.trim()) return;
    setCompSubmitting(true);
    const ticketId = `SHW-${String(Date.now()).slice(-5)}`;
    try {
      const payload = {
        ticket_id: ticketId,
        customer_name: compName.trim(),
        customer_phone: compPhone.trim(),
        order_number: compOrder.trim() || null,
        message: compMsg.trim(),
        status: "open" as const,
      };
      if (isSupabaseConfigured) {
        await supabase.from("complaints").insert(payload);
      }
      try {
        const prev = JSON.parse(localStorage.getItem("shinwari_local_complaints") || "[]");
        localStorage.setItem(
          "shinwari_local_complaints",
          JSON.stringify([
            { id: ticketId, ...payload, created_at: new Date().toISOString() },
            ...(Array.isArray(prev) ? prev : []),
          ].slice(0, 50))
        );
      } catch {
        // ignore storage errors
      }
    } catch {
      // fallback silently if complaints table is not yet created
    }
    setCompTicket(ticketId);
    setCompSubmitting(false);
  };

  const whatsappHref = whatsappNum
    ? `https://wa.me/${whatsappNum.startsWith("0") ? "92" + whatsappNum.slice(1) : whatsappNum}?text=${encodeURIComponent(
        `Complaint / Feedback (${compTicket || "New"}):\nName: ${compName}\nPhone: ${compPhone}${compOrder ? `\nOrder #: ${compOrder}` : ""}\nMessage: ${compMsg}`
      )}`
    : undefined;

  return (
    <div className="relative z-10 mt-12">
      {/* Customer Complaints & Direct Feedback Section */}
      <section id="complaints" className="mx-auto max-w-7xl px-4 sm:px-6 pb-8">
        <div
          className={`rounded-3xl border p-6 sm:p-8 shadow-xl ${
            isDark
              ? "bg-[radial-gradient(ellipse_at_top_left,rgba(245,158,11,0.16),transparent_60%),linear-gradient(135deg,rgba(46,19,26,0.92)_0%,rgba(22,38,32,0.92)_100%)] border-amber-300/25 text-white"
              : "bg-white border-zinc-200 text-zinc-900"
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-400/35 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-goldSoft">
                <AlertCircle className="h-3.5 w-3.5" />
                Direct Management Desk
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold">
                Complaints &amp; Feedback
              </h3>
              <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? "text-slate-300" : "text-zinc-600"}`}>
                Agar aap ko kisi order, quality, ya delivery timing par koi shikayat ya mashwara dena ho to seedha yahan submit karein — hamari management team foran action legi.
              </p>
            </div>

            <div className="lg:col-span-7">
              {compTicket ? (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 font-extrabold text-sm">
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Shikayat / Feedback Submit Ho Gaya! (Ref: {compTicket})</span>
                  </div>
                  <p className={`text-xs ${isDark ? "text-slate-200" : "text-zinc-700"}`}>
                    Hamari team jald aap se rabta karegi. Fori madad ke liye neeche WhatsApp par bhi bhej sakte hain:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-zinc-950"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send on WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCompTicket(null);
                        setCompName("");
                        setCompPhone("");
                        setCompOrder("");
                        setCompMsg("");
                      }}
                      className="rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold"
                    >
                      Submit Another
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleComplaintSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                      placeholder="Your Name *"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-xs ${
                        isDark
                          ? "bg-white/5 border-white/15 text-white placeholder-zinc-400"
                          : "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500"
                      }`}
                    />
                    <input
                      required
                      value={compPhone}
                      onChange={(e) => setCompPhone(e.target.value)}
                      placeholder="Phone Number *"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-xs ${
                        isDark
                          ? "bg-white/5 border-white/15 text-white placeholder-zinc-400"
                          : "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500"
                      }`}
                    />
                    <input
                      value={compOrder}
                      onChange={(e) => setCompOrder(e.target.value)}
                      placeholder="Order # (Optional)"
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-xs ${
                        isDark
                          ? "bg-white/5 border-white/15 text-white placeholder-zinc-400"
                          : "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500"
                      }`}
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={compMsg}
                    onChange={(e) => setCompMsg(e.target.value)}
                    placeholder="Apni shikayat ya feedback tafseel se likhein... *"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs ${
                      isDark
                        ? "bg-white/5 border-white/15 text-white placeholder-zinc-400"
                        : "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={compSubmitting}
                      className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-md transition disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {compSubmitting ? "Submitting..." : "Submit Complaint"}
                    </button>
                    {whatsappHref && compMsg.trim() && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-2.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/30"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send via WhatsApp
                      </a>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Embedded Google Maps Location Section Above Footer */}
      {embedUrl && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-10">
          <div
            className={`rounded-3xl overflow-hidden border shadow-2xl ${
              isDark
                ? "bg-[radial-gradient(ellipse_at_top_left,rgba(245,158,11,0.16),transparent_60%),linear-gradient(135deg,rgba(46,19,26,0.92)_0%,rgba(22,38,32,0.92)_100%)] border-amber-300/25"
                : "bg-white border-zinc-200"
            }`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 border border-gold/30 px-3 py-1 text-[11px] font-bold tracking-widest uppercase text-goldSoft">
                    <MapPin className="h-3.5 w-3.5" />
                    Find Our Kitchen
                  </span>
                  <h3
                    className={`mt-3 font-display text-2xl sm:text-3xl font-bold ${
                      isDark ? "text-white" : "text-zinc-950"
                    }`}
                  >
                    Visit {settings.hotel_name}
                  </h3>
                  <p
                    className={`mt-2 text-sm leading-relaxed ${
                      isDark ? "text-slate-300" : "text-zinc-600"
                    }`}
                  >
                    {footer.address || settings.location_label}
                  </p>
                  <div
                    className={`mt-4 inline-flex items-center gap-2 text-xs font-semibold ${
                      isDark ? "text-zinc-300" : "text-zinc-700"
                    }`}
                  >
                    <Clock className="h-4 w-4 text-goldSoft" />
                    <span>Open Daily: {hoursText}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <a
                    href={directMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-lg transition-all"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Open in Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={`tel:${settings.phone_number}`}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold border transition-colors ${
                      isDark
                        ? "border-white/20 text-white hover:bg-white/10"
                        : "border-zinc-300 text-zinc-900 hover:bg-zinc-100"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5 text-goldSoft" />
                    <span>Call Desk</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7 min-h-[260px] sm:min-h-[320px] bg-zinc-900">
                <iframe
                  title={`${settings.hotel_name} Location Map`}
                  src={embedUrl}
                  className="w-full h-full min-h-[260px] sm:min-h-[320px] border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Footer */}
      <footer
        className={`border-t transition-colors ${
          isDark
            ? "bg-[linear-gradient(135deg,#1f1116_0%,#181515_50%,#0f2620_100%)] border-amber-300/20 text-zinc-200"
            : "bg-white border-zinc-200 text-zinc-800"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={settings.logo_url && settings.logo_url !== "/images/shinwari-logo.jpg" ? settings.logo_url : "/images/shinwari-logo.png"}
                alt={settings.hotel_name}
                className="h-12 w-12 rounded-2xl object-cover ring-2 ring-gold/50"
              />
              <div>
                <div
                  className={`font-display text-lg font-extrabold ${
                    isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  {settings.hotel_name}
                </div>
                <div className="text-xs font-semibold text-goldSoft">
                  {settings.location_label}
                </div>
              </div>
            </div>

            <p
              className={`text-sm leading-relaxed max-w-md ${
                isDark ? "text-slate-300" : "text-zinc-600"
              }`}
            >
              {footer.tagline}
            </p>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-goldSoft shrink-0" />
                <span>{footer.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-goldSoft shrink-0" />
                <span>{hoursText}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-goldSoft shrink-0" />
                <a href={`tel:${settings.phone_number}`} className="hover:underline">
                  {settings.phone_number}
                </a>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {footer.whatsapp_number && (
                <a
                  href={`https://wa.me/${footer.whatsapp_number.replace(/[^0-9]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/25"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
              {footer.instagram_url && (
                <a
                  href={footer.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Instagram
                </a>
              )}
              {footer.facebook_url && (
                <a
                  href={footer.facebook_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                >
                  <Facebook className="h-3.5 w-3.5" />
                  Facebook
                </a>
              )}
            </div>
          </div>

          {/* Explore */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Explore
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/#deals" className="hover:text-goldSoft transition-colors">
                  Today&apos;s Live Deals
                </Link>
              </li>
              <li>
                <Link href="/menu" className="hover:text-goldSoft transition-colors">
                  Full Kitchen Menu
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-goldSoft transition-colors">
                  About Shinwari
                </Link>
              </li>
              <li>
                <Link href="/track" className="hover:text-goldSoft transition-colors">
                  Track Live Order &amp; OTP
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-goldSoft transition-colors">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Kitchen & Service Promise */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Kitchen &amp; Delivery
            </h4>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <div
                className={`rounded-2xl px-4 py-3 border ${
                  isDark
                    ? "bg-white/[0.04] border-white/10 text-zinc-200"
                    : "bg-zinc-50 border-zinc-200 text-zinc-700"
                }`}
              >
                <div className="font-bold text-sm mb-0.5">Online Delivery &amp; Takeaway</div>
                <div className="opacity-80">
                  Freshly fired on live charcoal upon order — tracked live with 5-digit OTP &amp; QR pass.
                </div>
              </div>
              <div
                className={`rounded-2xl px-4 py-3 border flex items-center justify-between ${
                  isDark
                    ? "bg-white/[0.04] border-white/10 text-zinc-200"
                    : "bg-zinc-50 border-zinc-200 text-zinc-700"
                }`}
              >
                <span className="font-bold">Kitchen Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-extrabold ${
                    settings.is_store_open
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-red-500/15 text-red-400"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      settings.is_store_open ? "bg-emerald-400" : "bg-red-400"
                    }`}
                  />
                  {settings.is_store_open ? "Open Now" : "Closed"}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          className={`border-t pt-4 pb-24 sm:pb-20 px-4 sm:px-6 text-xs ${
            isDark ? "border-white/10 text-zinc-400" : "border-zinc-200 text-zinc-500"
          }`}
        >
          <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              © {new Date().getFullYear()} {settings.hotel_name}. All rights reserved.
            </span>
            <span>Authentic Peshawari Mutton Karahi &amp; Charcoal BBQ • Rawalpindi, Islamabad &amp; Lalamusa</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
