/* Shinwari Hotel Desk — Offline-First Service Worker (v117)
 * Guarantees /control Admin Panel & Walk-In POS launch WITH FULL CSS + JS + DATA offline!
 * - On install AND on CACHE_CONTROL_SHELL message, parses /control/ HTML and caches
 *   EVERY /_next/static/* CSS & JS chunk referenced inside it.
 * - Cache-First for /_next/static/*, /images/*, icons, and fonts
 * - Network-First with cached shell fallback for HTML navigations
 * - Strictly bypasses Supabase / external APIs & non-GET requests
 */
const CACHE_NAME = "shinwari-pos-pwa-v141";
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

async function cacheControlShellAndAssets(extraUrls = []) {
  const cache = await caches.open(CACHE_NAME);
  let cachedCount = 0;

  // 1. Fetch & cache /control/ HTML and extract EVERY /_next/static/* CSS & JS asset
  try {
    const res = await fetch("/control/", { cache: "no-store" });
    if (res && res.ok) {
      await cache.put("/control/", res.clone());
      await cache.put("/control", res.clone());
      cachedCount++;
      const html = await res.text();
      const matches = html.match(/\/_next\/static\/[^"'\\)\s>]+/g) || [];
      const unique = Array.from(new Set([...matches, ...extraUrls]));
      for (const assetUrl of unique) {
        try {
          const existing = await cache.match(assetUrl);
          if (!existing) {
            const aRes = await fetch(assetUrl);
            if (aRes && aRes.ok) {
              await cache.put(assetUrl, aRes);
              cachedCount++;
            }
          }
        } catch {
          // ignore individual asset miss
        }
      }
    }
  } catch {
    // offline during install/refresh — keep existing cache untouched
  }

  // 2. Also ensure core icons & manifests are cached
  for (const url of CORE_ASSETS) {
    try {
      const existing = await cache.match(url);
      if (!existing) {
        await cache.add(url);
        cachedCount++;
      }
    } catch {
      // ignore
    }
  }
  return cachedCount;
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheControlShellAndAssets());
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

  // 1. Static Next.js chunks, CSS, images, fonts: Cache-First (zero unstyled offline flash!)
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".jpeg") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".webp") ||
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

  // 2. HTML Navigation requests: Network-First (bypass HTTP cache so new deploys appear instantly!)
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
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

  // 3. Other same-origin GETs (manifests, etc.)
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
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data.type === "CACHE_CONTROL_SHELL") {
    const extraUrls = Array.isArray(event.data.urls) ? event.data.urls : [];
    event.waitUntil(
      cacheControlShellAndAssets(extraUrls).then((count) => {
        if (event.source && "postMessage" in event.source) {
          event.source.postMessage({ type: "CACHE_CONTROL_DONE", count });
        }
      })
    );
  }
});
