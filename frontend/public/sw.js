const CACHE_NAME = "fintrack-pwa-v53";
const APP_ROUTES = ["/", "/cards", "/expenses", "/tools", "/sync"];
const CORE_ASSETS = [
  ...APP_ROUTES,
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-aru-192.png",
  "/icon-tara-192.png",
  "/icon-couple-192.png",
  "/apple-touch-icon.png",
];

function extractNextStaticUrls(htmlText) {
  const matches = new Set();
  const regex = /\/_next\/static\/[^"'\s<>)]+/g;
  let match;
  while ((match = regex.exec(htmlText)) !== null) {
    matches.add(match[0]);
  }
  return Array.from(matches);
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const discoveredStatic = new Set();

  await Promise.allSettled(
    CORE_ASSETS.map(async (path) => {
      try {
        const res = await fetch(path, { cache: "no-store" });
        if (res && res.ok) {
          await cache.put(path, res.clone());
          if (APP_ROUTES.includes(path)) {
            const html = await res.text();
            for (const assetUrl of extractNextStaticUrls(html)) {
              discoveredStatic.add(assetUrl);
            }
          }
        }
      } catch {
        // Ignore individual network failures during install
      }
    })
  );

  await Promise.allSettled(
    Array.from(discoveredStatic).map(async (assetUrl) => {
      try {
        const res = await fetch(assetUrl);
        if (res && res.ok) {
          await cache.put(assetUrl, res);
        }
      } catch {
        // Ignore individual chunk failures
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheAppShell());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

async function networkFirstWithFallback(request, fallbackKeys = []) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
      for (const alias of fallbackKeys) {
        if (alias) await cache.put(alias, networkResponse.clone());
      }
    }
    return networkResponse;
  } catch {
    const exactMatch = await cache.match(request);
    if (exactMatch) return exactMatch;

    for (const key of fallbackKeys) {
      if (!key) continue;
      const fallback = await cache.match(key);
      if (fallback) return fallback;
    }

    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // App Router RSC payload requests (client-side <Link> transitions)
  const isRscRequest = url.searchParams.has("_rsc") || request.headers.get("rsc") === "1";
  if (isRscRequest) {
    const rscAlias = `${url.pathname}?__rsc=1`;
    event.respondWith(networkFirstWithFallback(request, [rscAlias]));
    return;
  }

  // Full HTML document navigations (/, /cards, /modes, /sync)
  if (request.mode === "navigate") {
    event.respondWith(networkFirstWithFallback(request, [url.pathname, "/"]));
    return;
  }

  // Next.js static chunks (/_next/static/*) and public assets — network-first, cache-fallback
  if (
    url.pathname.startsWith("/_next/static/") ||
    CORE_ASSETS.includes(url.pathname) ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".json")
  ) {
    event.respondWith(networkFirstWithFallback(request, [url.pathname]));
    return;
  }

  event.respondWith(networkFirstWithFallback(request));
});
