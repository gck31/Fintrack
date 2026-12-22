const CACHE_NAME = "fintrack-pwa-v62";
const RUNTIME_CACHE_NAME = "fintrack-pwa-v62-runtime";
const MASCOT_CACHE_NAME = "fintrack-mascot-v1";
const FETCH_TIMEOUT_MS = 4000;
const MAX_RUNTIME_ENTRIES = 60;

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
  // Baseline primary `calm` mascot pose per persona (arthaMascotPools.ts maps `calm` -> `tea-ledger`)
  "/mascot/artha-solo_him-tea-ledger.webp",
  "/mascot/artha-solo_her-tea-ledger.webp",
  "/mascot/artha-couple-tea-ledger.webp",
];

function extractNextStaticUrls(htmlText) {
  const matches = new Set();
  const regex = /\/_next\/static\/[^"'\s<>)\\]+/g;
  let match;
  while ((match = regex.exec(htmlText)) !== null) {
    matches.add(match[0]);
  }
  return Array.from(matches);
}

function extractCssAssetUrls(cssText, cssUrl) {
  const matches = new Set();
  const regex = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
  let match;
  while ((match = regex.exec(cssText)) !== null) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith("data:") || raw.startsWith("#")) continue;
    try {
      const resolved = new URL(raw, new URL(cssUrl, self.location.origin));
      if (resolved.origin === self.location.origin) {
        matches.add(resolved.pathname + resolved.search);
      }
    } catch {
      // Ignore malformed CSS URLs
    }
  }
  return Array.from(matches);
}

async function fetchWithTimeout(request, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function putWithCap(cache, key, response, maxEntries = MAX_RUNTIME_ENTRIES) {
  await cache.delete(key);
  await cache.put(key, response);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    const toDelete = keys.slice(0, keys.length - maxEntries);
    await Promise.all(toDelete.map((k) => cache.delete(k)));
  }
}

async function matchFromCaches(keys) {
  const runtimeCache = await caches.open(RUNTIME_CACHE_NAME);
  const mascotCache = await caches.open(MASCOT_CACHE_NAME);
  const coreCache = await caches.open(CACHE_NAME);
  for (const key of keys) {
    if (!key) continue;
    const runtimeMatch = await runtimeCache.match(key);
    if (runtimeMatch) return runtimeMatch;
    const mascotMatch = await mascotCache.match(key);
    if (mascotMatch) return mascotMatch;
    const coreMatch = await coreCache.match(key);
    if (coreMatch) return coreMatch;
  }
  return null;
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const discoveredStatic = new Set();
  const failedRoutes = [];

  await Promise.allSettled(
    CORE_ASSETS.map(async (path) => {
      const isCoreRoute = APP_ROUTES.includes(path);
      try {
        const res = await fetchWithTimeout(path, { cache: "no-store" }, 8000);
        if (!res || !res.ok) {
          if (isCoreRoute) failedRoutes.push(path);
          return;
        }
        await cache.put(path, res.clone());
        if (isCoreRoute) {
          const html = await res.text();
          for (const assetUrl of extractNextStaticUrls(html)) {
            discoveredStatic.add(assetUrl);
          }
        }
      } catch {
        if (isCoreRoute) failedRoutes.push(path);
      }
    })
  );

  if (failedRoutes.length > 0) {
    throw new Error(`SW precache failed for core routes: ${failedRoutes.join(", ")}`);
  }

  const discoveredCssAssets = new Set();

  await Promise.allSettled(
    Array.from(discoveredStatic).map(async (assetUrl) => {
      try {
        const res = await fetchWithTimeout(assetUrl, {}, 8000);
        if (res && res.ok) {
          await cache.put(assetUrl, res.clone());
          const contentType = res.headers.get("content-type") || "";
          const cleanPath = assetUrl.split("?")[0];
          if (contentType.includes("text/css") || cleanPath.endsWith(".css")) {
            const cssText = await res.text();
            for (const cssAsset of extractCssAssetUrls(cssText, assetUrl)) {
              if (!discoveredStatic.has(cssAsset)) {
                discoveredCssAssets.add(cssAsset);
              }
            }
          }
        }
      } catch {
        // Ignore individual chunk failures
      }
    })
  );

  await Promise.allSettled(
    Array.from(discoveredCssAssets).map(async (assetUrl) => {
      try {
        const res = await fetchWithTimeout(assetUrl, {}, 8000);
        if (res && res.ok) {
          await cache.put(assetUrl, res);
        }
      } catch {
        // Ignore individual font/CSS asset failures
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_NAME &&
                key !== RUNTIME_CACHE_NAME &&
                key !== MASCOT_CACHE_NAME
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(request, fallbackKeys = []) {
  const cached = await matchFromCaches([request, ...fallbackKeys]);
  if (cached) return cached;

  try {
    const networkResponse = await fetchWithTimeout(request);
    if (networkResponse && networkResponse.ok) {
      const coreCache = await caches.open(CACHE_NAME);
      await coreCache.put(request, networkResponse.clone());
      for (const alias of fallbackKeys) {
        if (alias) await coreCache.put(alias, networkResponse.clone());
      }
    }
    return networkResponse;
  } catch {
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

async function networkFirstWithFallback(
  request,
  cacheKey,
  fallbackKeys = [],
  targetCacheName = RUNTIME_CACHE_NAME,
  maxEntries = MAX_RUNTIME_ENTRIES
) {
  try {
    const networkResponse = await fetchWithTimeout(request);
    if (networkResponse && networkResponse.ok) {
      const targetCache = await caches.open(targetCacheName);
      if (cacheKey) {
        if (typeof maxEntries === "number") {
          await putWithCap(targetCache, cacheKey, networkResponse.clone(), maxEntries);
        } else {
          await targetCache.put(cacheKey, networkResponse.clone());
        }
      }
    }
    return networkResponse;
  } catch {
    const fallback = await matchFromCaches([cacheKey, request, ...fallbackKeys]);
    if (fallback) return fallback;
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Immutable hashed Next.js static chunks (/_next/static/*) — cache-first, populate on miss
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, [url.pathname]));
    return;
  }

  // App Router RSC payload requests (client-side <Link> transitions)
  const isRscRequest = url.searchParams.has("_rsc") || request.headers.get("rsc") === "1";
  if (isRscRequest) {
    const rscKey = `${url.pathname}?__rsc=1`;
    event.respondWith(networkFirstWithFallback(request, rscKey, [url.pathname]));
    return;
  }

  // Full HTML document navigations (normalize cache key to pathname)
  if (request.mode === "navigate") {
    event.respondWith(networkFirstWithFallback(request, url.pathname, [url.pathname, "/"]));
    return;
  }

  // Dedicated persistent mascot pose cache (immune to SW version bumps & runtime 60-entry cap)
  if (url.pathname.startsWith("/mascot/")) {
    event.respondWith(
      networkFirstWithFallback(request, url.pathname, [url.pathname], MASCOT_CACHE_NAME, null)
    );
    return;
  }

  // Public assets — network-first with 4s timeout, normalized to pathname
  if (
    CORE_ASSETS.includes(url.pathname) ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".json") ||
    url.pathname.endsWith(".woff2")
  ) {
    event.respondWith(networkFirstWithFallback(request, url.pathname, [url.pathname]));
    return;
  }

  const normalizedKey = url.pathname + url.search;
  event.respondWith(networkFirstWithFallback(request, normalizedKey, [url.pathname]));
});
