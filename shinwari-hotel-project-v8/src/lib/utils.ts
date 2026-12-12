import { SiteSettings, SlaSettings } from "./types";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 1,
  hotel_name: "Shinwari Hotel",
  location_label: "Rawalpindi, Pakistan",
  phone_number: "+92 300 0000000",
  logo_url: "/images/shinwari-logo.jpg",
  opening_time: "12:00",
  closing_time: "02:00",
  is_store_open: true,
  gst_percent: 0,
  delivery_base_fee: 150,
  free_delivery_above: 2500,
  min_delivery_order: 500,
  sections: {
    hero: {
      badge: "RAWALPINDI • LIVE CHARCOAL KITCHEN",
      headline: "Real Charcoal. Zero Shortcuts.",
      subheadline:
        "Legendary Peshawari mutton karahi & smoky open-flame BBQ, cooked to order over real embers in Rawalpindi.",
      primary_cta_label: "Order Now",
      primary_cta_url: "#menu",
      secondary_cta_label: "Live Deals",
      secondary_cta_url: "#deals",
      media_mode: "slideshow",
      video_url: "",
      images: [
        "/images/hero-karahi.jpg",
        "/images/hero-bbq.jpg",
        "/images/hero-spread.jpg",
        "/images/hero-chicken-karahi.jpg",
      ],
    },
    deals: {
      title: "Today's Live Deals",
      subtitle: "Limited-time charcoal platters & family karahi combos.",
      cta_label: "Explore Full Menu",
      cta_url: "/menu",
    },
    specialties: {
      title: "Chef's Signature Cuts",
      subtitle: "Traditional namkeen dumba karahi & smoky seekh kabab.",
    },
    about: {
      title: "The Shinwari Fire",
      body: "Every karahi is cooked to order over glowing charcoal embers with fresh tomatoes, rock salt, and zero artificial shortcuts.",
      cta_label: "Our Story",
      cta_url: "/about",
    },
    footer: {
      address: "Murree Road, Rawalpindi",
      tagline: "Live Charcoal Kitchen • Delivery • Takeaway • Pre-Order Dine-In",
    },
    menu_download_url: "",
  },
};

export const DEFAULT_SLA_SETTINGS: SlaSettings = {
  id: 1,
  guarantee_enabled: true,
  off_banner_message:
    "Peak rush / weather alert: On-Time Free Guarantee is temporarily paused. Standard delivery 45-55 mins.",
  promised_minutes: 35,
  max_radius_km: 6,
  max_order_cap: 5000,
  reward_type: "free_order",
  restaurant_lat: 33.6007,
  restaurant_lng: 73.0679,
};

export function formatRs(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString("en-PK")}`;
}

export function formatCountdown(deadlineIso?: string | null, frozenAtIso?: string | null): {
  text: string;
  isLate: boolean;
} {
  if (!deadlineIso) return { text: "--:--", isLate: false };
  const target = new Date(deadlineIso).getTime();
  const now = frozenAtIso ? new Date(frozenAtIso).getTime() : Date.now();
  const diffSec = Math.floor((target - now) / 1000);
  const isLate = diffSec < 0;
  const abs = Math.abs(diffSec);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return { text: isLate ? `+${formatted} LATE` : formatted, isLate };
}
