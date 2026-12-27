"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Category, Product, SiteSettings, SlaSettings } from "@/lib/types";

interface SeoStructuredDataProps {
  settings: SiteSettings;
  sla: SlaSettings;
  products: Product[];
  categories: Category[];
  pageType?: "home" | "menu";
}

const SEO_KEYWORDS = [
  "Shinwari Hotel",
  "Shinwari Hotel Rawalpindi",
  "Shinwari Hotel Islamabad",
  "Shinwari Hotel Lalamusa",
  "Best Shinwari Hotel in Rawalpindi",
  "Best Restaurant in Rawalpindi",
  "Best Restaurant in Islamabad",
  "Best Restaurant in Lalamusa",
  "Best Hotel in Pakistan",
  "Best Peshawari Mutton Karahi",
  "Authentic Shinwari Karahi",
  "Peshawari Charsi Karahi Rawalpindi",
  "Chicken Karahi Delivery Rawalpindi",
  "Live Charcoal Tikka BBQ Pakistan",
  "Seekh Kabab Roghni Naan Delivery",
  "35 Minute Food Delivery Rawalpindi",
  "Online Food Order Takeaway Rawalpindi",
  "Family Restaurant Rawalpindi Islamabad",
  "Halal Pakistani Cuisine",
  "Best Desi Food Near Me",
].join(", ");

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  if (typeof document === "undefined" || !content) return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

export default function SeoStructuredData({
  settings,
  sla,
  products,
  categories,
  pageType = "home",
}: SeoStructuredDataProps) {
  const [origin, setOrigin] = useState("https://shanwari-website-dev.pages.dev");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const hotelName = settings.hotel_name || "Shinwari Hotel";
  const pageTitle =
    pageType === "menu"
      ? `Full Menu & Deals | ${hotelName} — Best Peshawari Karahi & BBQ in Rawalpindi, Islamabad & Lalamusa`
      : `${hotelName} | Best Peshawari Mutton Karahi, Charcoal BBQ & Food Delivery in Rawalpindi, Islamabad & Lalamusa`;

  const pageDescription = `${hotelName} (${settings.location_label || "Rawalpindi, Pakistan"}) — Authentic Peshawari Mutton Karahi, Chicken Karahi, Live Charcoal Tikka, Seekh Kabab & Roghni Naan with ${sla.promised_minutes}-Minute On-Time Delivery & Takeaway across Rawalpindi, Islamabad & Lalamusa.`;

  const heroImage =
    settings.sections.hero.images?.[0] || `${origin}/images/live-deals-logo.png`;

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = pageTitle;

    upsertMeta("name", "description", pageDescription);
    upsertMeta("name", "keywords", SEO_KEYWORDS);
    upsertMeta("name", "robots", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");
    upsertMeta("name", "geo.region", "PK-PB");
    upsertMeta("name", "geo.placename", "Rawalpindi, Islamabad, Lalamusa, Pakistan");
    upsertMeta(
      "name",
      "geo.position",
      `${sla.restaurant_lat || 33.6007};${sla.restaurant_lng || 73.0679}`
    );
    upsertMeta(
      "name",
      "ICBM",
      `${sla.restaurant_lat || 33.6007}, ${sla.restaurant_lng || 73.0679}`
    );

    upsertMeta("property", "og:type", "restaurant");
    upsertMeta("property", "og:site_name", hotelName);
    upsertMeta("property", "og:title", pageTitle);
    upsertMeta("property", "og:description", pageDescription);
    upsertMeta("property", "og:url", `${origin}${pageType === "menu" ? "/menu/" : "/"}`);
    upsertMeta("property", "og:image", heroImage);
    upsertMeta("property", "og:locale", "en_PK");

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", pageTitle);
    upsertMeta("name", "twitter:description", pageDescription);
    upsertMeta("name", "twitter:image", heroImage);

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", `${origin}${pageType === "menu" ? "/menu/" : "/"}`);
  }, [
    pageTitle,
    pageDescription,
    hotelName,
    origin,
    pageType,
    heroImage,
    sla.restaurant_lat,
    sla.restaurant_lng,
  ]);

  const jsonLd = useMemo(() => {
    const activeProducts = products.filter((p) => p.is_available);
    const menuSections = categories
      .filter((c) => c.is_active)
      .map((cat) => {
        const catItems = activeProducts
          .filter((p) => p.category_id === cat.id)
          .slice(0, 20)
          .map((item) => ({
            "@type": "MenuItem",
            name: item.name,
            description:
              item.description ||
              `Authentic ${item.name} prepared fresh at ${hotelName}.`,
            image: item.image_url || heroImage,
            offers: {
              "@type": "Offer",
              price: String(item.base_price || item.variations?.[0]?.price || 0),
              priceCurrency: "PKR",
              availability: "https://schema.org/InStock",
            },
          }));
        return {
          "@type": "MenuSection",
          name: cat.name,
          hasMenuItem: catItems,
        };
      })
      .filter((sec) => sec.hasMenuItem.length > 0);

    const restaurantSchema = {
      "@context": "https://schema.org",
      "@type": ["Restaurant", "LocalBusiness"],
      "@id": `${origin}/#restaurant`,
      name: hotelName,
      alternateName: [
        "Shinwari Hotel Rawalpindi",
        "Shinwari Hotel Islamabad",
        "Shinwari Hotel Lalamusa",
        "Best Shinwari Restaurant Pakistan",
        "Shinwari Karahi & BBQ",
      ],
      description: pageDescription,
      url: origin,
      logo: `${origin}/images/live-deals-logo.png`,
      image: [heroImage, `${origin}/images/live-deals-logo.png`],
      telephone: settings.phone_number || "+92 300 0000000",
      priceRange: "Rs. 500 - Rs. 4,500",
      servesCuisine: [
        "Pakistani",
        "Peshawari",
        "Shinwari",
        "Mutton Karahi",
        "Chicken Karahi",
        "Charcoal BBQ",
        "Halal",
      ],
      acceptsReservations: "False",
      address: {
        "@type": "PostalAddress",
        streetAddress:
          settings.sections.footer.address || "Main Murree Road, Rawalpindi",
        addressLocality: "Rawalpindi",
        addressRegion: "Punjab",
        addressCountry: "PK",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: sla.restaurant_lat || 33.6007,
        longitude: sla.restaurant_lng || 73.0679,
      },
      areaServed: [
        { "@type": "City", name: "Rawalpindi" },
        { "@type": "City", name: "Islamabad" },
        { "@type": "City", name: "Lalamusa" },
        { "@type": "Country", name: "Pakistan" },
      ],
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
          ],
          opens: settings.opening_time || "12:00",
          closes: settings.closing_time || "02:00",
        },
      ],
      hasMenu: {
        "@type": "Menu",
        name: `${hotelName} Official Menu`,
        url: `${origin}/menu/`,
        hasMenuSection: menuSections,
      },
      potentialAction: {
        "@type": "OrderAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${origin}/menu/`,
          actionPlatform: [
            "http://schema.org/DesktopWebPlatform",
            "http://schema.org/MobileWebPlatform",
          ],
        },
        deliveryMethod: [
          "http://purl.org/goodrelations/v1#DeliveryModeOwnFleet",
          "http://purl.org/goodrelations/v1#DeliveryModePickUp",
        ],
      },
    };

    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: `Which is the best Shinwari Hotel for Peshawari Mutton Karahi in Rawalpindi, Islamabad & Lalamusa?`,
          acceptedAnswer: {
            "@type": "Answer",
            text: `${hotelName} serves authentic Peshawari Mutton Karahi, Chicken Karahi, live charcoal BBQ tikka, seekh kabab, and fresh roghni naan with online delivery and takeaway across Rawalpindi, Islamabad, and Lalamusa.`,
          },
        },
        {
          "@type": "Question",
          name: `How does ${hotelName}'s ${sla.promised_minutes}-Minute On-Time Delivery Guarantee work?`,
          acceptedAnswer: {
            "@type": "Answer",
            text: `Orders placed within ${sla.max_radius_km} km qualify for our ${sla.promised_minutes}-Minute On-Time Delivery Guarantee, complete with live GPS tracking and a 5-digit OTP verification pass.`,
          },
        },
        {
          "@type": "Question",
          name: `Can I order Takeaway Pickup online from ${hotelName}?`,
          acceptedAnswer: {
            "@type": "Answer",
            text: `Yes, select Takeaway Pickup in your order bag to receive an instant 5-digit OTP and QR pickup pass for fast counter collection.`,
          },
        },
      ],
    };

    return [restaurantSchema, faqSchema];
  }, [
    products,
    categories,
    hotelName,
    heroImage,
    origin,
    pageDescription,
    settings.phone_number,
    settings.sections.footer.address,
    settings.opening_time,
    settings.closing_time,
    sla.restaurant_lat,
    sla.restaurant_lng,
    sla.promised_minutes,
    sla.max_radius_km,
  ]);

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
    />
  );
}
