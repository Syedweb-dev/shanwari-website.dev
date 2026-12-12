import React from "react";
import Link from "next/link";
import { MapPin, Phone, Clock, Flame } from "lucide-react";
import { SiteSettings } from "@/lib/types";

export default function Footer({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="border-t border-white/10 bg-obsidian/90 pt-16 pb-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-white/10">
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-ember to-red-900 flex items-center justify-center border border-white/15">
                <Flame className="h-5 w-5 text-goldSoft" />
              </div>
              <div>
                <div className="font-display text-xl font-bold text-white">
                  {settings.hotel_name}
                </div>
                <div className="text-xs text-zinc-400">
                  {settings.location_label}
                </div>
              </div>
            </div>
            <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
              {settings.sections.footer.tagline}
            </p>
            <div className="flex flex-wrap gap-4 text-xs text-zinc-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-ember" />
                {settings.sections.footer.address}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-goldSoft" />
                {settings.opening_time} – {settings.closing_time}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-emerald-400" />
                {settings.phone_number}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Explore
            </div>
            <ul className="space-y-2 text-sm text-zinc-300">
              <li>
                <a href="/#deals" className="hover:text-white transition-colors">
                  Today&apos;s Live Deals
                </a>
              </li>
              <li>
                <a href="/#menu" className="hover:text-white transition-colors">
                  Full Menu
                </a>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition-colors">
                  About Shinwari
                </Link>
              </li>
              <li>
                <Link href="/track" className="hover:text-goldSoft transition-colors">
                  Track Live Order
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy-policy"
                  className="hover:text-white transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Staff Portals
            </div>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <Link
                  href="/reception"
                  className="hover:text-white transition-colors"
                >
                  Receptionist Live Desk
                </Link>
              </li>
              <li>
                <Link href="/rider" className="hover:text-white transition-colors">
                  Rider Delivery App
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white transition-colors">
                  Admin CMS & Reports
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <span>
            © {new Date().getFullYear()} {settings.hotel_name}. All rights reserved.
          </span>
          <span>Powered by Next.js + Supabase Realtime + Cloudflare</span>
        </div>
      </div>
    </footer>
  );
}
