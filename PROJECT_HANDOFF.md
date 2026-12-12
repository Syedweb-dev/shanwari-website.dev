# Shinwari Hotel Rawalpindi — Project Handoff & Continuation Guide

Use this file together with the GitHub repository (`https://github.com/Syedweb-dev/shanwari-website.dev`) when continuing development in a new AI chat session.

## 1. Tech Stack & Hosting (100% Free Tier, Zero Card)
- **Frontend**: Next.js 14 (`output: 'export'` static export) + Tailwind CSS + Framer Motion + Lucide Icons, deployed on **Cloudflare Pages** (`shanwari-website-dev.pages.dev`).
- **Database, Auth & Realtime**: **Supabase** (Single project: `paupisuqegnbysxmuhgq.supabase.co`) holding PostgreSQL tables, RLS policies, `SECURITY DEFINER` RPCs, and Realtime (`postgres_changes`).
- **Dynamic Media Uploads**: **Cloudinary Free** (`cloud_name: hq7ylbft`, `upload_preset: shinwari_menu`) using client-side WebP compression (`src/lib/cloudinary.ts`).
- **Static Core Media**: Stored under `public/images/` (`shinwari-logo.jpg`, `hero-karahi.jpg`, `hero-bbq.jpg`, `hero-spread.jpg`, `hero-chicken-karahi.jpg`).

## 2. Environment Variables (Configured in Cloudflare Pages)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`
- `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`

## 3. Portals & Routes
1. **Customer Storefront (`/`)**:
   - Apple Liquid Glass navbar (`Navbar.tsx`) with custom 3D logo, black hover-elevated nav links, phone/WhatsApp pill, and obsidian-gold `Order` button.
   - Bright Gen Z Hero (`HeroKenBurns.tsx`) with unlimited automatic Ken Burns zoom-in/zoom-out slideshow OR Video mode, live SLA Guarantee status pill, and formal obsidian-gold hairline CTA buttons.
   - Menu intentionally starts empty so the client adds dishes/photos via `/admin`.
   - Spacious Checkout Drawer (`CartCheckoutDrawer.tsx`) supporting Delivery (with high-accuracy `watchPosition` GPS + embedded map preview + Google Maps link parser), Takeaway, and Pre-Order Dine-In.
   - Persistent `localStorage` (`shinwari_active_order`) banner on `/` showing active Order # and 5-digit OTP until completed.
2. **Customer Live Tracking (`/track`)**:
   - Private order status (`Order Received` -> `Accepted` -> `Rider On Way` -> `At Your Gate` -> `Completed`), live SLA countdown, 5-digit OTP card, and printable digital invoice.
3. **Receptionist Live Desk (`/reception`)**:
   - Per-tab password lock (`sessionStorage`), live sound alerts (`Start Shift`), `<1s` Realtime queue, 80mm thermal KOT & Customer Bill print, Quick Walk-In Bill (with `Payment Received` marking `invoices.billing_status = 'paid'`), and strict delivery workflow (must select a Rider before accepting a delivery order).
4. **Rider Portal (`/rider`)**:
   - Single-device session lock (`active_session_token` in `riders` table; must Logout before logging in on another device), live Rider GPS tracking, distance shown strictly in **meters**, **100m geofence lock** on `Reached Gate` (enforced in UI + SQL `rider_reached_gate`), Google Maps Directions link, and 5-digit OTP verification (`verify_delivery_otp` with 5-attempt lock).
5. **Admin CMS & Operations (`/admin`)**:
   - Structured CMS for Brand Logo, Hotel Name, Phone, Open/Close status, Hero Media Mode (Unlimited Slideshow Photos or Video URL), Hero Headline/Buttons, Menu & Rate List (with toggleable Variations & Add-ons ON/OFF buttons + Cloudinary upload), On-Time Guarantee SLA Control Center, Riders Manager (with `Reset Login` session unlock), and Billing Z-Report + CSV export.

## 4. Database Schema & RPCs (`supabase/schema.sql`)
- Staff Auth Accounts: `admin@shanwari.com` and `receptionist@shanwari.com`.
- Key RPCs: `create_order`, `get_customer_order`, `rider_login`, `rider_logout`, `get_rider_orders`, `rider_reached_gate` (100m geofence), `verify_delivery_otp`.

## 5. User Preferences & Next Work
- **Communication Language**: Always reply in **Roman Urdu** or **English** (never Urdu/Devanagari script).
- **Next Planned Work**: Once the user finishes testing the v5 Hero + Menu + Reception + Rider flow with the client, continue UI polishing for the rest of the sections below the Hero (Deals, Specialties, Menu cards, Footer) in the same bright Apple Liquid Glass + Formal Obsidian style.

## Latest Update (v7 Polish)
- **Horizontal Marquee Sections**: `Today's Live Deals`, `Chef's Signature Cuts`, and `Full Menu` (homepage default) now render in continuous smooth horizontal marquees (`src/components/MarqueeRow.tsx`) with pause-on-hover.
- **Full Menu View All + Dedicated `/menu` Page + PDF/Card Download**: Homepage `Full Menu` has a `View All` stacked-grid toggle, a dedicated `/menu` route (`src/app/menu/page.tsx`), and a `Download Menu` / `Save / Print PDF` button (supporting Admin-uploaded menu card/PDF URL via `sections.menu_download_url` in `/admin` CMS).
- **Animated 3-Slide Delivery Guarantee Section**: `src/components/DeliveryGuaranteeShowcase.tsx` sits between `Chef's Signature Cuts` and `Full Menu` with 3 editorial photos (`step-order.jpg`, `step-delivery.jpg`, `step-free.jpg`), alternating zoom-in/zoom-out transitions, and synced live `sla.promised_minutes` copy.
- **MANTO-Style 3D Takeaway Bag Drop-In Animation**: `src/components/BagDropAnimation.tsx` drops the ordered dish card into a 3D branded Shinwari kitchen bag and flies it to the Navbar `Order` button.

## Latest Update (v8 Polish)
- **Bright Black Default + Black/White Theme Switcher**: Default theme is luminous Bright Black (`#111318`) with soft white ambient blur glows between sections and from the sides; users can toggle between Black and White anytime via `FloatingThemeSwitcher` (`src/components/ThemeToggle.tsx`).
- **Zero Outline Borders & Champagne Gold Accent**: Removed all outline/border rings on the header pill, logo, and glass buttons; replaced red/green customer accents with Champagne Gold (`#D4AF37`).
- **Seamless Marquee Loop**: Updated `src/components/MarqueeRow.tsx` to repeat half-tracks 4x so even 1–3 items loop continuously with zero gaps or jumps.
- **Live Charcoal Kitchen Dispatch Animation**: Replaced shopping bag animation with `src/components/KitchenDispatchAnimation.tsx` showing the ordered dish entering the live charcoal kitchen pass before flying to the `Order` button.
- **Scroll Reveal Animations**: Added `framer-motion` `whileInView` entrance animations across all homepage sections.
