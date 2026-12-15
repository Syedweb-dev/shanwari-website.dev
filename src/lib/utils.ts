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

export function validateAndNormalizePkPhone(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  let cleaned = raw.trim().replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+92")) {
    cleaned = "0" + cleaned.slice(3);
  } else if (cleaned.startsWith("0092")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("92") && cleaned.length >= 11) {
    cleaned = "0" + cleaned.slice(2);
  } else if (/^3[0-9]{9}$/.test(cleaned)) {
    cleaned = "0" + cleaned;
  }

  const isMobile = /^03[0-9]{9}$/.test(cleaned);
  const isPtcl = /^0(2[125]|4[0-24-9]|5[1-8]|6[1-8]|7[1-4]|8[1-6]|9[1-6])[0-9]{7,8}$/.test(cleaned);

  if (!isMobile && !isPtcl) {
    return {
      valid: false,
      normalized: cleaned,
      error:
        "Sahi 11-digit Pakistani Mobile (03XXXXXXXXX / +923XXXXXXXXX) ya PTCL number (e.g. 051XXXXXXX) darj karein.",
    };
  }

  // Reject all-repeated dummy digits like 03000000000 or 0511111111
  const tail = cleaned.slice(-8);
  if (/^(.)\1+$/.test(tail)) {
    return {
      valid: false,
      normalized: cleaned,
      error: "Asal aur valid Pakistani Mobile ya PTCL number darj karein.",
    };
  }

  return { valid: true, normalized: cleaned };
}
