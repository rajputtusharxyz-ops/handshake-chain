const CACHE_NAME = "handshake-chain-v1";
const IMAGE_CACHE = "handshake-chain-images-v1";

const APP_SHELL = ["/", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== IMAGE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Cache Wikimedia Commons / Wikipedia portraits with cache-first + background refresh
  if (
    url.hostname === "upload.wikimedia.org" ||
    url.hostname === "thumb.wikimedia.org"
  ) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && (res.ok || res.type === "opaque")) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Only handle same-origin GET requests below
  if (url.origin !== self.location.origin) return;

  // Never cache admin APIs
  if (url.pathname.startsWith("/api/admin")) return;

  // Current puzzle & public people roster: network-first, cache fallback for offline mode
  if (
    url.pathname === "/api/puzzle/today" ||
    url.pathname === "/api/people"
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes.ok) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: "Offline and no cached puzzle available yet." }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
      })
    );
    return;
  }

  // Navigation & static assets: only cache public root "/" and static bundles (never admin paths)
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (
          res.ok &&
          ((request.mode === "navigate" && url.pathname === "/") ||
            url.pathname.startsWith("/_next/static"))
        ) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          const fallback = await caches.match("/");
          if (fallback) return fallback;
        }
        return new Response("Offline", { status: 503 });
      })
  );
});
