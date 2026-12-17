const prefix = "ameridle-" + self.registration.scope + "-",
  cacheName = prefix + "1";
const assets = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "map.js",
  "game.js",
  "states.json",
  "map.json",
  "outfit.woff2",
  "logo.svg",
  "manifest.webmanifest",
  "180.png",
  "192.png",
  "512.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(assets.map((x) => new Request(x, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    e.request.url.startsWith(self.registration.scope)
  )
    e.respondWith(
      caches
        .open(cacheName)
        .then(
          async (c) =>
            (await c.match(e.request, { ignoreSearch: true })) ||
            fetch(e.request),
        ),
    );
});
