"use client";

import { useEffect } from "react";
import UnifiedCommandCenter from "@/components/UnifiedCommandCenter";

export default function ControlCommandCenterPage() {
  useEffect(() => {
    const link =
      (document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null) ||
      document.createElement("link");
    link.rel = "manifest";
    link.href = "/manifest-admin.json";
    if (!link.parentNode) document.head.appendChild(link);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // ignore SW registration failure on unsupported environments
      });
    }
  }, []);

  return <UnifiedCommandCenter mode="reception" />;
}
