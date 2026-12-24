"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";

const CURRENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "";

export default function UpdateAvailableBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  const checkForUpdate = useCallback(async () => {
    if (!CURRENT_BUILD_ID || typeof window === "undefined") return;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string };
      const remoteVersion = String(data?.version || "").trim();
      if (remoteVersion && remoteVersion !== CURRENT_BUILD_ID) {
        setUpdateAvailable(true);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    // Check shortly after boot, then every 60s, on focus, and on visibility resume
    const bootTimer = setTimeout(checkForUpdate, 5000);
    const interval = setInterval(checkForUpdate, 60000);

    const onFocus = () => checkForUpdate();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkForUpdate();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearTimeout(bootTimer);
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkForUpdate]);

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      // Clear Cache Storage (PWA / WebView / Electron cached bundles)
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      // Unregister stale service workers if present
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Proceed to reload regardless
    }
    const url = new URL(window.location.href);
    url.searchParams.set("_u", Date.now().toString(36));
    window.location.replace(url.toString());
  };

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md"
    >
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#12161d]/95 backdrop-blur-md border border-white/15 px-4 py-3 text-white shadow-2xl">
        <div className="min-w-0">
          <p className="text-xs font-bold text-white leading-tight">
            New update available
          </p>
          <p className="text-[11px] text-zinc-300 leading-tight mt-0.5">
            Please update to load the latest version.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleApplyUpdate}
            disabled={updating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-70 px-3.5 py-2 text-xs font-extrabold text-zinc-950 transition active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updating ? "animate-spin" : ""}`} />
            {updating ? "Updating..." : "Update"}
          </button>
          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
