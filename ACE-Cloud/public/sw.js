const cache = "ace-mobile-v10";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/",
          "/style.css",
          "/icon.svg",
          "/apple-touch-icon.png",
          "/app.js",
          "/rooms.js",
          "/manifest.webmanifest",
        ]),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    new URL(e.request.url).origin === location.origin
  )
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
