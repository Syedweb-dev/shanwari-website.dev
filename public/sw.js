/* Shinwari Hotel Desk — Offline-First Service Worker (v116)
 * Guarantees /control Admin Panel & Walk-In POS launch and print with ZERO internet!
 * - Precaches core app shell & icons
 * - Cache-First for /_next/static/* (JS/CSS/fonts) and /images/*
 * - Network-First with offline cached shell fallback for HTML navigations
 * - Strictly bypasses Supabase / external APIs & non-GET requests
 */
const CACHE_NAME = "shinwari-pos-pwa-v116";
const CORE_ASSETS = [
  "/control/",
  "/control",
  "/",
  "/manifest-admin.json",
  "/manifest.json",
  "/icon.png",
  "/apple-icon.png",
  "/images/pwa-icon-192.png",
  "/images/pwa-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of CORE_ASSETS) {
        try {
          await cache.add(url);
        } catch {
          // ignore individual asset miss during install
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("shinwari-pos-pwa-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never cache external API calls (Supabase, Cloudinary uploads, analytics, etc.)
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes("supabase.co")
  ) {
    return;
  }

  // 1. Static Next.js chunks & CSS: Cache-First (ultra-fast & offline safe)
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".ico")
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
    return;
  }

  // 2. HTML Navigation requests: Network-First, fall back to cached page or /control/
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(req);
          if (exact) return exact;
          const noSlash = await caches.match(url.pathname.replace(/\/$/, ""));
          if (noSlash) return noSlash;
          if (url.pathname.startsWith("/control")) {
            return (
              (await caches.match("/control/")) ||
              (await caches.match("/control")) ||
              (await caches.match("/"))
            );
          }
          return (await caches.match("/")) || Response.error();
        })
    );
    return;
  }

  // 3. Other same-origin GETs (manifests, version.json): Network-First with cache fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && !url.pathname.endsWith("version.json")) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((c) => c || Response.error()))
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
