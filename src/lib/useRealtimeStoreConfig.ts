"use client";

import { useEffect, useRef } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { SiteSettings, SlaSettings } from "@/lib/types";

interface UseRealtimeStoreConfigOptions {
  setSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  setSla?: React.Dispatch<React.SetStateAction<SlaSettings>>;
  onStoreClosedLive?: (reason: string) => void;
  onStoreOpenedLive?: () => void;
}

export function useRealtimeStoreConfig({
  setSettings,
  setSla,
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

    const fetchLatest = async () => {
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

    const channel = supabase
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
      )
      .subscribe();

    const pollTimer = setInterval(fetchLatest, 5000);
    window.addEventListener("focus", fetchLatest);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("focus", fetchLatest);
      supabase.removeChannel(channel);
    };
  }, [setSettings, setSla]);
}
