const CACHE = "davatnameh-shell-v35";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=20261228-40",
  "./app.js?v=20261228-46",
  "./offline-store.js?v=20261228-46",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith("davatnameh-shell-") && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function cacheSuccessfulResponse(cache, request, response) {
  if (!response || !response.ok || response.type === "opaque") return;
  const cacheControl = response.headers.get("cache-control") || "";
  if (/no-store/i.test(cacheControl)) return;
  try {
    await cache.put(request, response.clone());
  } catch {
    // A cache write failure must never block the network response.
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const isNavigation = request.mode === "navigate";
  const isStaticAsset = /\.(?:css|js|mjs|svg|png|jpe?g|webp|ico|webmanifest|woff2?)$/i.test(url.pathname);

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    if (isStaticAsset) {
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        await cacheSuccessfulResponse(cache, request, response);
        return response;
      } catch {
        return new Response("این فایل در حالت آفلاین در دسترس نیست.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    }

    try {
      const response = await fetch(request);
      await cacheSuccessfulResponse(cache, request, response);
      return response;
    } catch {
      const cached = await cache.match(request);
      if (cached) return cached;

      if (isNavigation) {
        const appShell = await cache.match("./") || await cache.match("./index.html");
        if (appShell) return appShell;
      }

      return new Response("اتصال برقرار نیست و این محتوا در حافظه آفلاین موجود نیست.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
