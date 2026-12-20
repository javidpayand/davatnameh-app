const CACHE = "davatnameh-shell-v24";
const ASSETS = ["./","./index.html","./styles.css?v=20261220-24","./app.js?v=20261220-24","./manifest.webmanifest","./icon.svg","./assets/invitation-backgrounds/wedding.svg","./assets/invitation-backgrounds/engagement.svg","./assets/invitation-backgrounds/birthday.svg","./assets/invitation-backgrounds/opening.svg","./assets/invitation-backgrounds/graduation.svg","./assets/invitation-backgrounds/formal.svg","./assets/invitation-backgrounds/general.svg","./assets/invitation-backgrounds/memorial.svg","./assets/invitation-backgrounds/nowruz.svg","./assets/invitation-backgrounds/yalda.svg","./assets/invitation-backgrounds/chaharshanbe.svg","./assets/invitation-backgrounds/sizdahbedar.svg","./assets/invitation-backgrounds/mehrgan.svg","./assets/invitation-backgrounds/sepandarmazgan.svg","./assets/invitation-backgrounds/sdeh.svg","./assets/invitation-backgrounds/tirgan.svg"];
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    const copy=response.clone(); caches.open(CACHE).then(c=>c.put(event.request,copy)); return response;
  }).catch(()=>caches.match(event.request).then(r=>r || caches.match("./index.html"))));
});