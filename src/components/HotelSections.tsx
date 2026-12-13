"use client";

import React, { useState } from "react";
import { ChevronDown, ExternalLink, MapPin, ShieldCheck, Star } from "lucide-react";
import { SiteSettings } from "@/lib/types";
import Hotel3DShowcase from "@/components/Hotel3DShowcase";

interface HotelSectionsProps {
  settings: SiteSettings;
  theme?: "dark" | "light";
}

const DEFAULT_FAQS = [
  {
    question: "Is all mutton and chicken 100% fresh and Halal?",
    answer:
      "Yes, every single karahi and BBQ skewer is prepared from fresh, daily-sourced 100% Halal meat cooked to order over live natural charcoal.",
  },
  {
    question: "How does your 35-Minute On-Time Delivery Guarantee work?",
    answer:
      "Delivery orders within our guarantee radius carry a live countdown timer. If your rider arrives late, our SLA reward policy applies automatically.",
  },
  {
    question: "How do Takeaway Pickup OTP & QR codes work?",
    answer:
      "When you place a Takeaway order, you receive a unique 5-digit OTP and QR pass in your Live Track Pass. Show it at our counter to collect your hot order securely.",
  },
  {
    question: "Can I order for family gatherings or bulk events?",
    answer:
      "Yes! Check our All Deals section for family platters and combo bundles, or call our direct kitchen hotline for custom bulk dastarkhwan orders.",
  },
];

export default function HotelSections({
  settings,
  theme = "dark",
}: HotelSectionsProps) {
  const isDark = theme === "dark";
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const exterior = settings.sections.exterior;
  const reviewsCfg = settings.sections.reviews;
  const faqs =
    settings.sections.faqs && settings.sections.faqs.length > 0
      ? settings.sections.faqs
      : DEFAULT_FAQS;
  const reviews = reviewsCfg?.items || [];

  return (
    <>
      {/* Hotel Exterior & Ambiance Showcase */}
      <section className="relative z-10 py-14 px-4 sm:px-6 mx-auto max-w-7xl">
        <div className="glass-adaptive rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 relative overflow-hidden">
            {exterior?.display_mode === "image" && exterior?.image_url ? (
              <div className="h-72 sm:h-96 bg-zinc-900 relative overflow-hidden">
                <img
                  src={exterior.image_url}
                  alt={exterior?.title || `${settings.hotel_name} Exterior`}
                  loading="lazy"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/images/shinwari-logo.png";
                  }}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white">
                  <MapPin className="h-3.5 w-3.5 text-goldSoft" />
                  <span>{exterior?.location_note || settings.sections.footer.address}</span>
                </div>
              </div>
            ) : (
              <Hotel3DShowcase
                hotelName={settings.hotel_name}
                locationNote={exterior?.location_note || settings.sections.footer.address}
              />
            )}
          </div>

          <div className="lg:col-span-6 p-7 sm:p-10 space-y-4">
            <h2
              className={`font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              {exterior?.title || `Visit ${settings.hotel_name}`}
            </h2>
            <p
              className={`text-sm sm:text-base leading-relaxed ${
                isDark ? "text-slate-300" : "text-zinc-700"
              }`}
            >
              {exterior?.description ||
                "Step into a warm, welcoming family dining atmosphere where open charcoal pits, gleaming copper & iron karahis, and traditional Shinwari hospitality come together. Perfect for family dinners, late-night karahi cravings, and quick takeaway pickups."}
            </p>
            {settings.sections.footer.map_link && (
              <a
                href={settings.sections.footer.map_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-md"
              >
                <MapPin className="h-3.5 w-3.5" />
                Get Directions on Google Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Trusted By & Google Reviews */}
      {reviewsCfg?.enabled !== false && (
        <section className="relative z-10 py-14 px-4 sm:px-6 mx-auto max-w-7xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  Trusted By {reviewsCfg?.total_reviews || "5,000+"} Guests •{" "}
                  {reviewsCfg?.rating_score || "4.9"} ★ on Google
                </span>
              </div>
              <h2
                className={`mt-1 font-display text-3xl sm:text-4xl font-bold ${
                  isDark ? "text-white" : "text-zinc-950"
                }`}
              >
                {reviewsCfg?.title || "Trusted By Karahi Lovers"}
              </h2>
              <p
                className={`mt-1 text-sm ${
                  isDark ? "text-slate-300" : "text-zinc-600"
                }`}
              >
                {reviewsCfg?.subtitle ||
                  "Real dining & delivery experiences shared by our guests."}
              </p>
            </div>
            {reviewsCfg?.google_review_url && (
              <a
                href={reviewsCfg.google_review_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-md self-start sm:self-auto"
              >
                <Star className="h-3.5 w-3.5 fill-current" />
                View / Write Google Review
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {reviews.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {reviews.map((rev, idx) => (
              <div
                key={`${rev.author}-${idx}`}
                className="glass-adaptive rounded-3xl p-6 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: Math.min(5, Math.max(1, rev.rating || 5)) }).map(
                      (_, sIdx) => (
                        <Star key={sIdx} className="h-4 w-4 fill-current" />
                      )
                    )}
                  </div>
                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      isDark ? "text-slate-200" : "text-zinc-700"
                    }`}
                  >
                    &ldquo;{rev.text}&rdquo;
                  </p>
                </div>
                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="font-bold">{rev.author}</span>
                  <span className="opacity-60">{rev.date || "Google Review"}</span>
                </div>
              </div>
            ))}
          </div>
          ) : (
            <div className="glass-adaptive rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs sm:text-sm opacity-80">
                Guest reviews can be added directly from Admin Panel or viewed live on Google Maps.
              </div>
              {reviewsCfg?.google_review_url && (
                <a
                  href={reviewsCfg.google_review_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold shrink-0"
                >
                  Open Google Reviews
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* Frequently Asked Questions */}
      <section className="relative z-10 py-14 px-4 sm:px-6 mx-auto max-w-4xl">
        <div className="text-center mb-8">
          <h2
            className={`font-display text-3xl sm:text-4xl font-bold ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            Frequently Asked Questions
          </h2>
          <p
            className={`mt-1.5 text-sm ${
              isDark ? "text-slate-300" : "text-zinc-600"
            }`}
          >
            Everything you need to know about our live charcoal kitchen, delivery &amp; takeaway.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((f, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="glass-adaptive rounded-2xl overflow-hidden border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left font-bold text-sm"
                >
                  <span>{f.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-goldSoft shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div
                    className={`px-5 pb-4 text-xs sm:text-sm leading-relaxed ${
                      isDark ? "text-slate-300" : "text-zinc-600"
                    }`}
                  >
                    {f.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
