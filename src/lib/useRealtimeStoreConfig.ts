"use client";

import { useEffect, useRef } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { subscribeOrderPulse } from "@/lib/realtimePulse";
import { fetchBundledCatalog } from "@/lib/smartDbClient";
import { Category, Product, SiteSettings, SlaSettings } from "@/lib/types";

interface UseRealtimeStoreConfigOptions {
  setSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  setSla?: React.Dispatch<React.SetStateAction<SlaSettings>>;
  setCategories?: React.Dispatch<React.SetStateAction<Category[]>>;
  setProducts?: React.Dispatch<React.SetStateAction<Product[]>>;
  onStoreClosedLive?: (reason: string) => void;
  onStoreOpenedLive?: () => void;
}

const ADAPTIVE_POLL_MS = 120_000;
const FOCUS_COOLDOWN_MS = 15_000;

export function useRealtimeStoreConfig({
  setSettings,
  setSla,
  setCategories,
  setProducts,
  onStoreClosedLive,
  onStoreOpenedLive,
}: UseRealtimeStoreConfigOptions) {
  const prevOpenRef = useRef<boolean | null>(null);
  const lastFocusSyncRef = useRef(0);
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

    const syncBundle = async (forceEdgeCheck = false) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      try {
        const bundle = await fetchBundledCatalog({
          minIntervalMs: forceEdgeCheck ? 0 : 10_000,
          forceEdgeCheck,
        });
        if (!bundle) return;
        if (bundle.settings) applySettings(bundle.settings);
        if (setSla && bundle.sla) setSla(bundle.sla);
        if (setCategories && bundle.categories.length > 0) {
          setCategories(bundle.categories);
        }
        if (setProducts && bundle.products.length > 0) {
          setProducts(bundle.products.filter((item) => item.is_available !== false));
        }
      } catch {
        // ignore transient network errors
      }
    };

    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < FOCUS_COOLDOWN_MS) return;
      lastFocusSyncRef.current = now;
      syncBundle(false);
    };

    // Single shared WebSocket channel (no duplicate channel per tab)
    const unsubPulse = subscribeOrderPulse((payload) => {
      if (
        payload?.type === "config_updated" ||
        payload?.type === "catalog_updated"
      ) {
        syncBundle(true);
      }
    });

    const pollTimer = setInterval(() => syncBundle(false), ADAPTIVE_POLL_MS);
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("focus", onFocus);
      unsubPulse();
    };
  }, [setSettings, setSla, setCategories, setProducts]);
}
