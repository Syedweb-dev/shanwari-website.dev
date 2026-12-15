"use client";

import { useEffect, useRef } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { subscribeOrderPulse } from "@/lib/realtimePulse";
import { Category, Product, SiteSettings, SlaSettings } from "@/lib/types";

interface UseRealtimeStoreConfigOptions {
  setSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  setSla?: React.Dispatch<React.SetStateAction<SlaSettings>>;
  setCategories?: React.Dispatch<React.SetStateAction<Category[]>>;
  setProducts?: React.Dispatch<React.SetStateAction<Product[]>>;
  onStoreClosedLive?: (reason: string) => void;
  onStoreOpenedLive?: () => void;
}

export function useRealtimeStoreConfig({
  setSettings,
  setSla,
  setCategories,
  setProducts,
  onStoreClosedLive,
  onStoreOpenedLive,
}: UseRealtimeStoreConfigOptions) {
  const prevOpenRef = useRef<boolean | null>(null);
  const closedCbRef = useRef(onStoreClosedLive);
  const openedCbRef = useRef(onStoreOpenedLive);
  closedCbRef.current = onStoreClosedLive;
  openedCbRef.current = onStoreOpenedLive;

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const applySettings = (next: SiteSettings) => {
      if (prevOpenRef.current === true && next.is_store_open === false) {
        closedCbRef.current?.(
          next.sections?.store_closed_reason?.trim() ||
            "Kitchen is currently closed. Online orders are temporarily paused."
        );
      } else if (prevOpenRef.current === false && next.is_store_open === true) {
        openedCbRef.current?.();
      }
      prevOpenRef.current = next.is_store_open !== false;
      setSettings(next);
    };

    const fetchConfig = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      try {
        const [sRes, slaRes] = await Promise.all([
          supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
          setSla
            ? supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle()
            : Promise.resolve({ data: null }),
        ]);
        if (sRes.data) applySettings(sRes.data as SiteSettings);
        if (setSla && slaRes.data) setSla(slaRes.data as SlaSettings);
      } catch {
        // ignore transient network errors
      }
    };

    const fetchCatalog = async () => {
      if (!setCategories && !setProducts) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      try {
        const [cRes, pRes] = await Promise.all([
          setCategories
            ? supabase.from("categories").select("*").eq("is_active", true).order("sort_order")
            : Promise.resolve({ data: null }),
          setProducts
            ? supabase.from("products").select("*").order("sort_order")
            : Promise.resolve({ data: null }),
        ]);
        if (setCategories && cRes.data) setCategories(cRes.data as Category[]);
        if (setProducts && pRes.data) setProducts(pRes.data as Product[]);
      } catch {
        // ignore transient network errors
      }
    };

    const fetchAll = () => {
      fetchConfig();
      fetchCatalog();
    };

    let channel = supabase
      .channel("shinwari-live-store-config")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "site_settings", filter: "id=eq.1" },
        (payload) => {
          if (payload.new) applySettings(payload.new as SiteSettings);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "sla_settings", filter: "id=eq.1" },
        (payload) => {
          if (setSla && payload.new) setSla(payload.new as SlaSettings);
        }
      );

    if (setCategories) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "categories" },
        () => {
          fetchCatalog();
        }
      );
    }
    if (setProducts) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          fetchCatalog();
        }
      );
    }
    channel.subscribe();

    const unsubPulse = subscribeOrderPulse((payload) => {
      if (payload?.type === "config_updated") {
        fetchConfig();
      } else if (payload?.type === "catalog_updated") {
        fetchCatalog();
      }
    });

    const pollTimer = setInterval(fetchAll, 30000);
    window.addEventListener("focus", fetchAll);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("focus", fetchAll);
      unsubPulse();
      supabase.removeChannel(channel);
    };
  }, [setSettings, setSla, setCategories, setProducts]);
}
