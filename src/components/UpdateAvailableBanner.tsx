"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";

const CURRENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "";
const DISMISSED_KEY = "shinwari_dismissed_build_v128";
const APPLIED_KEY = "shinwari_applied_build_v128";

/**
 * v128 Non-Looping Lightweight Update Banner:
 *  - Deterministic version check (NEVER triggers on normal refreshes)
 *  - Checks softly once after 15s, then every 10 minutes (zero lag / churn)
 *  - Remembers dismissed & applied versions so it can NEVER loop infinitely
 *  - Safe reload without nuking the entire offline POS IndexedDB/SW unexpectedly
 */
export default function UpdateAvailableBanner() {
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);

  const checkForUpdate = useCallback(async () => {
    if (!CURRENT_BUILD_ID || typeof window === "undefined") return;
    if (document.visibilityState === "hidden") return;
    try {
      const res = await fetch("/version.json", {
        cache: "no-cache",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string };
      const remote = String(data?.version || "").trim();
      if (!remote || remote === CURRENT_BUILD_ID) return;

      const dismissedVer = sessionStorage.getItem(DISMISSED_KEY);
      const appliedVer = localStorage.getItem(APPLIED_KEY);
      if (dismissedVer === remote || appliedVer === remote) return;

      setRemoteVersion(remote);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const bootTimer = setTimeout(checkForUpdate, 15_000);
    const interval = setInterval(checkForUpdate, 10 * 60 * 1000);
    return () => {
      clearTimeout(bootTimer);
      clearInterval(interval);
    };
  }, [checkForUpdate]);

  const handleDismiss = () => {
    if (remoteVersion) {
      try {
        sessionStorage.setItem(DISMISSED_KEY, remoteVersion);
      } catch {
        // ignore
      }
    }
    setDismissed(true);
  };

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      if (remoteVersion) {
        localStorage.setItem(APPLIED_KEY, remoteVersion);
      }
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
    } catch {
      // proceed to reload safely
    }
    window.location.reload();
  };

  if (!remoteVersion || dismissed) return null;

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
            Tap Update to load the latest version.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleApplyUpdate}
            disabled={updating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-70 px-3.5 py-2 text-xs font-extrabold text-zinc-950 transition active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updating ? "animate-spin" : ""}`} />
            {updating ? "Updating..." : "Update"}
          </button>
          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
