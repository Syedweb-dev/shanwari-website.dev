import React from "react";
import Link from "next/link";
import { MapPin, Phone, Clock } from "lucide-react";
import { SiteSettings } from "@/lib/types";

export default function Footer({
  settings,
  theme = "dark",
}: {
  settings: SiteSettings;
  theme?: "dark" | "light";
}) {
  const isDark = theme === "dark";

  return (
    <footer
      className={`pt-16 pb-10 transition-colors ${
        isDark
          ? "bg-[#0B0D11] text-zinc-200 border-t border-white/10"
          : "bg-white text-zinc-900 border-t border-zinc-200"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div
          className={`grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b ${
            isDark ? "border-white/10" : "border-zinc-200"
          }`}
        >
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={settings.logo_url || "/images/shinwari-logo.jpg"}
                alt={settings.hotel_name}
                className="h-11 w-11 rounded-full object-cover shadow-sm"
              />
              <div>
                <div
                  className={`font-display text-xl font-bold ${
                    isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  {settings.hotel_name}
                </div>
                <div
                  className={`text-xs ${
                    isDark ? "text-zinc-400" : "text-zinc-500"
                  }`}
                >
                  {settings.location_label}
                </div>
              </div>
            </div>
            <p
              className={`text-sm max-w-md leading-relaxed ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              {settings.sections.footer.tagline}
            </p>
            <div
              className={`flex flex-wrap gap-4 text-xs pt-1 ${
                isDark ? "text-zinc-300" : "text-zinc-700"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-goldSoft" />
                {settings.sections.footer.address}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-goldSoft" />
                {settings.opening_time} – {settings.closing_time}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-goldSoft" />
                {settings.phone_number}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? "text-zinc-400" : "text-zinc-500"
              }`}
            >
              Explore
            </div>
            <ul
              className={`space-y-2 text-sm ${
                isDark ? "text-zinc-300" : "text-zinc-700"
              }`}
            >
              <li>
                <a
                  href="/#deals"
                  className="hover:text-goldSoft transition-colors"
                >
                  Today&apos;s Live Deals
                </a>
              </li>
              <li>
                <Link
                  href="/menu"
                  className="hover:text-goldSoft transition-colors"
                >
                  Full Menu
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="hover:text-goldSoft transition-colors"
                >
                  About Shinwari
                </Link>
              </li>
              <li>
                <Link
                  href="/track"
                  className="hover:text-goldSoft font-semibold transition-colors"
                >
                  Track Live Order
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy-policy"
                  className="hover:text-goldSoft transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? "text-zinc-400" : "text-zinc-500"
              }`}
            >
              Staff Portals
            </div>
            <ul
              className={`space-y-2 text-sm ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              <li>
                <Link
                  href="/reception"
                  className="hover:text-goldSoft transition-colors"
                >
                  Receptionist Live Desk
                </Link>
              </li>
              <li>
                <Link
                  href="/rider"
                  className="hover:text-goldSoft transition-colors"
                >
                  Rider Delivery App
                </Link>
              </li>
              <li>
                <Link
                  href="/admin"
                  className="hover:text-goldSoft transition-colors"
                >
                  Admin CMS & Reports
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div
          className={`pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs ${
            isDark ? "text-zinc-500" : "text-zinc-500"
          }`}
        >
          <span>
            © {new Date().getFullYear()} {settings.hotel_name}. All rights reserved.
          </span>
          <span>Live Charcoal Ordering • Fast Rawalpindi Delivery</span>
        </div>
      </div>
    </footer>
  );
}
