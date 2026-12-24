export interface LiveDealSchedule {
  product_id: string;
  duration_days: number;
  starts_at: string;
  expires_at: string;
  deal_price?: number;
  quantity?: number;
}

export interface OwnerProfile {
  name?: string;
  role?: string;
  bio?: string;
  image_url?: string;
}

export interface ExteriorSection {
  display_mode?: "3d" | "image";
  title?: string;
  subtitle?: string;
  description?: string;
  location_note?: string;
  image_url?: string;
}

export interface ReceptionistStaff {
  id: string;
  name: string;
  phone?: string;
  passcode: string;
  is_active: boolean;
}

export interface TopVideoReel {
  url: string;
  label: string;
  caption?: string;
}

export interface TopVideosSectionConfig {
  mode?: "9:16" | "16:9";
  title?: string;
  subtitle?: string;
  widescreen_url?: string;
  widescreen_title?: string;
  reels?: TopVideoReel[];
}

export interface ReviewItem {
  author: string;
  rating: number;
  text: string;
  date?: string;
}

export interface ReviewsSectionConfig {
  enabled?: boolean;
  title?: string;
  subtitle?: string;
  google_review_url?: string;
  rating_score?: string;
  total_reviews?: string;
  items?: ReviewItem[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface SiteSections {
  hero: {
    badge: string;
    headline: string;
    subheadline: string;
    primary_cta_label: string;
    primary_cta_url: string;
    secondary_cta_label: string;
    secondary_cta_url: string;
    images: string[];
    media_mode?: "slideshow" | "video";
    video_url?: string;
  };
  deals: {
    title: string;
    subtitle: string;
    cta_label: string;
    cta_url: string;
  };
  specialties: {
    title: string;
    subtitle: string;
  };
  about: {
    title: string;
    body: string;
    cta_label: string;
    cta_url: string;
  };
  footer: {
    address: string;
    tagline: string;
    map_link?: string;
    whatsapp_number?: string;
    hours_label?: string;
    instagram_url?: string;
    facebook_url?: string;
  };
  navbar?: {
    menu_label?: string;
    deals_label?: string;
    about_label?: string;
    track_label?: string;
    order_button_label?: string;
  };
  live_deals?: LiveDealSchedule[];
  menu_download_url?: string;
  store_closed_reason?: string;
  admin_passcode?: string;
  reception_login_id?: string;
  reception_passcode?: string;
  owner?: OwnerProfile;
  exterior?: ExteriorSection;
  top_videos?: TopVideosSectionConfig;
  reviews?: ReviewsSectionConfig;
  faqs?: FaqItem[];
  mission?: string;
  vision?: string;
  delivery_fee_enabled?: boolean;
  receptionists?: ReceptionistStaff[];
  stats_strip?: StatStripItem[];
}

export interface StatStripItem {
  id: string;
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  label: string;
  sublabel?: string;
  use_sla_minutes?: boolean;
}

export interface SiteSettings {
  id: number;
  hotel_name: string;
  location_label: string;
  phone_number: string;
  logo_url: string;
  opening_time: string;
  closing_time: string;
  is_store_open: boolean;
  gst_percent: number;
  delivery_base_fee: number;
  free_delivery_above: number;
  min_delivery_order: number;
  sections: SiteSections;
}

export interface SlaSettings {
  id: number;
  guarantee_enabled: boolean;
  off_banner_message: string;
  promised_minutes: number;
  max_radius_km: number;
  max_order_cap: number;
  reward_type: "free_order" | "fifty_percent" | "voucher";
  restaurant_lat: number;
  restaurant_lng: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
}

export interface ProductOption {
  label: string;
  price: number;
}

export interface Product {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  image_url: string;
  base_price: number;
  variations: ProductOption[];
  addons: ProductOption[];
  is_available: boolean;
  is_special: boolean;
  is_deal: boolean;
  deal_badge: string;
  prep_minutes: number;
  sort_order: number;
}

export interface CartItem {
  cartId: string;
  product: Product;
  variationLabel: string;
  unitBasePrice: number;
  selectedAddons: ProductOption[];
  quantity: number;
}

export interface Rider {
  id: string;
  name: string;
  phone: string;
  login_id?: string;
  email?: string;
  pin_code?: string;
  is_active: boolean;
}

export interface InvoiceData {
  invoice_number: string;
  items_snapshot: Array<{
    name: string;
    variation: string;
    addons: ProductOption[];
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  subtotal: number;
  delivery_fee: number;
  tax_amount: number;
  discount_amount: number;
  grand_total: number;
  billing_status: "unpaid" | "paid" | "free_late_guarantee" | "void";
  created_at: string;
}

export interface OrderRecord {
  id: string;
  order_number: number;
  tracking_token?: string;
  order_type: "delivery" | "takeaway" | "dine_in" | "walk_in";
  status:
    | "pending"
    | "cooking"
    | "ready"
    | "out_for_delivery"
    | "arrived"
    | "delivered"
    | "cancelled";
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  distance_km?: number | null;
  cooking_notes: string;
  delivery_otp?: string;
  otp_attempts?: number;
  otp_locked?: boolean;
  rider_id?: string | null;
  sla_eligible: boolean;
  sla_promised_minutes: number;
  late_guarantee_triggered: boolean;
  early_arrival_flagged?: boolean;
  ordered_at: string;
  accepted_at?: string | null;
  arrived_at?: string | null;
  delivered_at?: string | null;
  deadline_at?: string | null;
  invoice?: InvoiceData;
  invoices?: InvoiceData | InvoiceData[];
}

export interface ComplaintRecord {
  id: string;
  ticket_id: string;
  customer_name: string;
  customer_phone: string;
  order_number?: string | null;
  message: string;
  status: "open" | "resolved";
  created_at: string;
}
